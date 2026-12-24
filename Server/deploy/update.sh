#!/bin/bash
# (Re)starts the Momento API from the code in /opt/momento. Run on the server with:
#   sudo momento-update
# which first gets the latest code from GitHub, then runs this file.
set -euo pipefail

if [ ! -s /opt/momento-config/server.env ]; then
  echo "The settings file /opt/momento-config/server.env is empty. Fill it in first (see README.md)."
  exit 1
fi

# ---- Only code whose server tests passed (audit B2) ----
# The "Server tests" GitHub Action (.github/workflows/server-tests.yml) runs on every push to main. This waits for
# its run on the commit being deployed (up to 20 minutes) and stops unless it passed.
#   sudo momento-update --force    deploys anyway (an emergency fix, or GitHub being down)
if [ "${1:-}" = "--force" ]; then
  echo "--force: deploying without checking the server tests."
else
  SHA="$(git -C /opt/momento rev-parse HEAD)"
  URL="https://api.github.com/repos/teamHexarch/Momento/actions/workflows/server-tests.yml/runs?head_sha=$SHA&per_page=1"
  echo "Checking the server tests for ${SHA:0:7}..."
  STATE=""
  for _ in $(seq 1 80); do
    STATE="$(curl -fsS --max-time 15 "$URL" 2>/dev/null | python3 -c 'import sys, json
runs = json.load(sys.stdin).get("workflow_runs") or []
print(runs[0]["status"] + ":" + str(runs[0]["conclusion"]) if runs else "none")' 2>/dev/null || echo "unreachable")"
    case "$STATE" in
      completed:success) echo "Server tests passed."; break ;;
      completed:*) echo "The server tests for ${SHA:0:7} didn't pass ($STATE). Not deploying."
        echo "See https://github.com/teamHexarch/Momento/actions/workflows/server-tests.yml (or: sudo momento-update --force)"
        exit 1 ;;
      *) sleep 15 ;;
    esac
  done
  if [ "$STATE" != "completed:success" ]; then
    echo "The server tests for ${SHA:0:7} haven't finished ($STATE). Not deploying; try again in a few minutes (or --force)."
    exit 1
  fi
fi

# The API can't open the settings folder any more (it used to see it as /config). None of Momento's own settings name a
# file there; if one was added by hand, stop before anything changes, and name the setting (never its value).
if grep -qE "^[A-Za-z_0-9]+=[\"']?(file:/*)?/config/" /opt/momento-config/server.env; then
  echo "These settings point at a file in /config, which the API can no longer open. Not deploying:"
  grep -E "^[A-Za-z_0-9]+=[\"']?(file:/*)?/config/" /opt/momento-config/server.env | cut -d= -f1
  exit 1
fi

cd /opt/momento/Server/deploy
. ./common.sh
mkdir -p "$STATE"
# Never at the same time as the weekly Node and Caddy update
exec 9> "$LOCK"
flock -w 900 9 || { echo "The weekly Node and Caddy update is still running. Try again in a few minutes."; exit 1; }
echo "Serving on: $API_DOMAINS"

# The website too, once /opt/momento-config/site-domain names it (see "Serving the website from this server" in
# README.md). Its files are fetched now and then every 2 minutes, so website changes go live by themselves
# (the website's files have their own user, which can write nowhere else)
id momento-site > /dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin momento-site
mkdir -p /opt/momento-www
chown -R momento-site: /opt/momento-www
if [ -s /opt/momento-config/site-domain ]; then
  cat > /etc/systemd/system/momento-site.service <<'UNIT'
[Unit]
Description=Fetch the newest Momento website
[Service]
Type=oneshot
User=momento-site
# git reads no settings files here: none anyone else on the server could write can change what it does
Environment=HOME=/nonexistent GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
NoNewPrivileges=yes
ProtectSystem=strict
ReadWritePaths=/opt/momento-www
PrivateTmp=yes
ExecStart=/bin/bash /opt/momento/Server/deploy/site-update.sh
UNIT
  cat > /etc/systemd/system/momento-site.timer <<'UNIT'
[Unit]
Description=Fetch the newest Momento website every 2 minutes
[Timer]
OnBootSec=1min
OnUnitActiveSec=2min
[Install]
WantedBy=timers.target
UNIT
  systemctl daemon-reload
  systemctl enable --now momento-site.timer
  # the first copy now (through the same locked-down service as the timer's)
  systemctl start momento-site.service || echo "The website couldn't be fetched just now; it is tried again in 2 minutes."
  echo "Website on: $SITE_DOMAIN"
fi

# Security updates of Node and Caddy, every week in the night (deploy/image-update.sh)
cat > /etc/systemd/system/momento-images.service <<'UNIT'
[Unit]
Description=Update Node and Caddy for Momento
After=docker.service network-online.target
Wants=network-online.target
[Service]
Type=oneshot
ExecStart=/bin/bash /opt/momento/Server/deploy/image-update.sh
UNIT
cat > /etc/systemd/system/momento-images.timer <<'UNIT'
[Unit]
Description=Update Node and Caddy for Momento every week
[Timer]
OnCalendar=Wed *-*-* 03:30:00 Australia/Melbourne
RandomizedDelaySec=20min
Persistent=true
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now momento-images.timer

# A mistake in the Caddyfile would take the API's HTTPS down with it: Caddy checks it first
docker compose run --rm --no-deps -T caddy caddy validate --config /etc/caddy/Caddyfile > /dev/null

docker compose up -d --build --remove-orphans
# The Caddyfile is mounted into the container as a single file. When git replaces it with a newer one (a new file on disk),
# the running Caddy keeps seeing the old one and a "reload" re-reads that, so an edited Caddyfile needs a fresh container
# (a second or two; the certificates are kept in a volume). Unchanged: it is just read again, without dropping requests.
if [ "$(docker compose exec -T caddy sha256sum /etc/caddy/Caddyfile 2>/dev/null | cut -d' ' -f1)" != "$(sha256sum Caddyfile | cut -d' ' -f1)" ]; then
  echo "The web server's settings changed: starting it again."
  docker compose up -d --force-recreate --no-deps caddy > /dev/null
else
  docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile > /dev/null 2>&1 || docker compose restart caddy > /dev/null
fi
docker image prune -f > /dev/null

echo "Waiting for the API to start..."
for _ in $(seq 1 30); do
  if api_ok; then
    # (the weekly update only touches code that got this far)
    git -C "$REPO_DIR" rev-parse HEAD > "$STATE/deployed"
    echo "Node and Caddy update themselves every week. Next: $(systemctl show -p NextElapseUSecRealtime --value momento-images.timer 2>/dev/null || true)"
    echo "Momento API is running. Its startup messages:"
    docker compose logs --no-log-prefix --tail 8 api
    exit 0
  fi
  sleep 2
done
echo "The API didn't start. Its last messages:"
docker compose logs --no-log-prefix --tail 40 api
exit 1
