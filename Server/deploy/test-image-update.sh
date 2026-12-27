#!/bin/bash
# Checks deploy/image-update.sh with real Docker images: a small stand-in for the API starts on an older Node behind an
# older Caddy, and the update has to move both, or go back when the API doesn't work on the newer Node.
# Run by the "Server tests" GitHub Action only: it uses the server's own folders (/opt/momento…) and ports 80 and 443.
set -euo pipefail
[ "${GITHUB_ACTIONS:-}" = true ] && [ "$(id -u)" = 0 ] || { echo "Only for GitHub Actions, as root."; exit 2; }
trap 'echo "::error::test-image-update.sh stopped at line $LINENO: $BASH_COMMAND"' ERR
cd "$(dirname "$0")/.."
fail=0
check() { if eval "$2"; then echo "ok   $1"; else echo "::error::FAIL $1"; fail=1; fi; }
digest() { docker pull -q "$1" > /dev/null; docker image inspect -f '{{index .RepoDigests 0}}' "$1" | sed 's/.*@//'; }

# ---- The real API builds and loads on the newest Node, the way image-update.sh tries it ----
docker build -q --build-arg NODE_IMAGE=node:24-bookworm-slim -t momento-real . > /dev/null
check "the real API loads, with the limits docker-compose.yml sets" "docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges:true --tmpfs /tmp:size=64m,noexec -e JWT_SECRET=only-for-this-test-0123456789-0123456789 -e MONGODB_URI=mongodb://127.0.0.1:1/x \
  momento-real node --input-type=module -e \"await import('./src/app.js'); process.exit(0)\""

# ---- A small server with the real deploy folder ----
oldNode="node:24-bookworm-slim@$(digest node:24.11-bookworm-slim)"; oldCaddy="caddy:2-alpine@$(digest caddy:2.9-alpine)"
S=/opt/momento/Server
mkdir -p $S/src/config $S/src/services /opt/momento-config /opt/momento-www/current /var/lib/momento
cp -r deploy $S/
sed -i "s#caddy:2-alpine@sha256:[0-9a-f]*#$oldCaddy#" $S/deploy/docker-compose.yml
{ sed -n '/^ARG NODE_IMAGE=/p; /^FROM /p' Dockerfile | sed "s#node:24-bookworm-slim@sha256:[0-9a-f]*#$oldNode#"; echo 'WORKDIR /app'; echo 'COPY . .'; echo 'CMD ["node", "src/server.js"]'; } > $S/Dockerfile
echo '{"type":"module"}' > $S/package.json
echo 'export const ok = () => !process.env.ONLY_NODE || process.version.startsWith(process.env.ONLY_NODE);' > $S/src/app.js
echo 'import http from "node:http"; import { ok } from "./app.js";
http.createServer((q, r) => { r.statusCode = ok() ? 200 : 503; r.end(JSON.stringify({ ok: ok() })); }).listen(8080);
process.on("SIGTERM", () => process.exit(0));' > $S/src/server.js
echo 'export const config = { security: {}, support: { inbox: "team" } };' > $S/src/config/env.js
echo 'export async function sendTeamMail({ title, to }) { console.log(`MAIL to ${to}: ${title}`); }' > $S/src/services/teamMail.js
echo home > /opt/momento-www/current/index.html
echo http://api.test > /opt/momento-config/domains; echo http://site.test > /opt/momento-config/site-domain
git -C /opt/momento init -q; git -C /opt/momento add -A; git -C /opt/momento -c user.name=t -c user.email=t@example.invalid commit -qm test
git -C /opt/momento rev-parse HEAD > /var/lib/momento/deployed

cd $S/deploy
start() {  # the settings; starts on the older two
  rm -f /var/lib/momento/{images,rejected}; echo "$1" > /opt/momento-config/server.env
  # (up to 3 times: fetching an image can fail for a moment; what Docker said shows when it keeps failing)
  local try
  for try in 1 2 3; do
    (. ./common.sh; docker compose up -d --build > /tmp/start 2>&1) && break
    [ $try = 3 ] && { echo "::error::the stand-in couldn't be started: $(tail -3 /tmp/start | tr '\n' ' ')"; exit 1; }
    sleep 15
  done
  for _ in $(seq 1 30); do curl -fs -H 'Host: api.test' http://127.0.0.1/api/health > /dev/null && return; sleep 1; done
  echo "::error::the stand-in didn't start"; docker compose logs --tail 20; exit 1
}
node_now() { docker compose exec -T api node -v; }
caddy_now() { docker compose exec -T caddy caddy version | cut -d' ' -f1; }
answers() { curl -fs -H 'Host: api.test' http://127.0.0.1/api/health | grep -q '"ok":true' && curl -fs http://127.0.0.1/ | grep -q home; }

start "A=1"
# ---- The containers' limits (docker-compose.yml, W-22) ----
check "the API's own files can't be changed" '! docker compose exec -T api sh -c "echo x > /app/x" 2> /dev/null'
check "the API can write to /tmp and the photo folder" 'docker compose exec -T api sh -c "echo x > /tmp/x && echo x > /app/uploads/x"'
check "the API has no powers and can't gain any" 'docker compose exec -T api sh -c "grep -Eq ^CapBnd:.0+$ /proc/1/status && grep -Eq ^NoNewPrivs:.1 /proc/1/status"'
check "Caddy's own files can't be changed" '! docker compose exec -T caddy sh -c "echo x > /etc/x" 2> /dev/null'
check "Caddy has only the power to use ports 80 and 443" 'docker compose exec -T caddy sh -c "grep -Eq ^CapBnd:.0*400$ /proc/1/status && grep -Eq ^NoNewPrivs:.1 /proc/1/status"'
n="$(node_now)"; c="$(caddy_now)"
bash image-update.sh | tee /tmp/out
check "both moved on (Node $n to $(node_now), Caddy $c to $(caddy_now))" '[ "$(node_now)" != "$n" ] && [ "$(caddy_now)" != "$c" ]'
check "still answering" answers
check "both remembered" '[ "$(grep -c "@sha256:" /var/lib/momento/images)" = 2 ]'
before="$(docker compose ps -q | sort)"; bash image-update.sh
check "a second run restarts nothing" '[ "$(docker compose ps -q | sort)" = "$before" ]'
check "the next momento-update keeps them" '(. ./common.sh; docker compose up -d --build > /dev/null 2>&1; [ "$(docker compose exec -T caddy caddy version | cut -d" " -f1)" != "'"$c"'" ] && [ "$(docker compose exec -T api node -v)" != "'"$n"'" ])'

start "ONLY_NODE=$n"
bash image-update.sh | tee /tmp/out
check "an API that fails on the newer Node: back on $n" '[ "$(node_now)" = "$n" ] && answers'
check "staff are emailed" 'grep -q "MAIL to team: An automatic update was undone" /tmp/out'
check "it isn't tried again" 'bash image-update.sh | grep -q "didn.t work before"'

# ---- Caddy goes back too: this curl fails for as long as the newer one runs ----
start "A=1"
real="$(command -v curl)"; mkdir -p /tmp/fake
printf '#!/bin/bash\ncd %s/deploy; [ "$(docker compose exec -T caddy caddy version < /dev/null | cut -d" " -f1)" = "%s" ] || exit 22\nexec %s "$@"\n' "$S" "$c" "$real" > /tmp/fake/curl
chmod +x /tmp/fake/curl
PATH="/tmp/fake:$PATH" bash image-update.sh | tee /tmp/out
check "a newer Caddy that doesn't answer: back on $c" '[ "$(caddy_now)" = "$c" ] && answers'
check "staff are emailed about it" 'grep -q "MAIL to team: An automatic update was undone" /tmp/out'
check "Node still moved on" '[ "$(node_now)" != "$n" ]'
docker compose down -v > /dev/null 2>&1
exit $fail
