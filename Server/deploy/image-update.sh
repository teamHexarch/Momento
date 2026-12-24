#!/bin/bash
# Keeps Node and Caddy up to date by itself: security fixes for both arrive as newer copies of their images. Run every
# week by the momento-images timer (deploy/update.sh), or by hand: sudo systemctl start momento-images
# What it did: journalctl -u momento-images
#
# For each of the two: gets the newest copy of the version named in the code (node:22…, caddy:2…), tries it, and keeps it
# only if Momento still answers. If not, the old one goes straight back, staff get an email, and that copy isn't tried
# again. It never moves to another major version: that is a change in the code (README, "Node and Caddy updates").
# The images stay exact (name@sha256:…): what was tried is what runs, also after the next momento-update.
set -euo pipefail
cd "$(dirname "$0")"
. ./common.sh

mkdir -p "$STATE"
# Never at the same time as momento-update
exec 9> "$LOCK"
flock -n 9 || { echo "An update is running. Trying again next week."; exit 0; }

# The API's image is built from the code in $REPO_DIR. Code that was fetched but not deployed (its tests failed, say) must
# not go live this way
same_code() { [ "$(git -C "$REPO_DIR" rev-parse HEAD)" = "$(cat "$STATE/deployed" 2>/dev/null)" ]; }
if ! same_code; then
  echo "The code here isn't the code that's running. Run sudo momento-update first."; exit 0
fi

tell() {  # subject, words: an email to staff (the API sends it), and the log
  echo "$1: $2"
  timeout 60 docker compose exec -T api node --input-type=module -e "
    const { config } = await import('./src/config/env.js'), { sendTeamMail } = await import('./src/services/teamMail.js');
    const [title, words] = process.argv.slice(1);
    await sendTeamMail({ group: 'system', kind: 'security', to: config.security.alertEmail || config.support.inbox, title, html: '<p>' + words + '</p>' });
    process.exit(0);" "$1" "$2" || echo "(the email couldn't be sent)"
}

# Does the whole thing answer through Caddy? The API on any of its addresses (an old one may have no certificate any
# more), and the website if this server has it
web_ok() {
  local one host port ok=1
  for one in ${API_DOMAINS//,/ }; do
    case "$one" in http://*) host="${one#http://}"; port=80 ;; *) host="$one"; port=443; one="https://$one" ;; esac
    if curl -fsS --max-time 10 --resolve "$host:$port:127.0.0.1" "$one/api/health" 2>/dev/null | grep -q '"ok":true'; then ok=0; break; fi
  done
  [ $ok = 0 ] || return 1
  [ "$SITE_DOMAIN" = "http://site.invalid" ] || curl -fsS --max-time 10 -o /dev/null http://127.0.0.1/ 2>/dev/null
}
wait_for() { for _ in $(seq 1 45); do "$@" && return 0; sleep 2; done; return 1; }   # up to about 90 seconds

keep() { { grep -v "^$1=" "$STATE/images" 2>/dev/null || true; echo "$1=$2"; } > "$STATE/images.new"; mv "$STATE/images.new" "$STATE/images"; }
reject() {  # image, why
  echo "$1" >> "$STATE/rejected"
  tell "An automatic update was undone" "The newest ${1%%@*} didn't work with Momento ($2). The one from before is running again. The next newer one is tried by itself."
}

# Sets $new to the newest copy of the same version, or fails when there is nothing to do
newer() {
  local now="$1" tag="${1%@*}" made
  if ! docker pull -q "$tag" > /dev/null; then echo "$tag couldn't be fetched. Trying again next week."; return 1; fi
  new="$tag@$(docker image inspect -f '{{index .RepoDigests 0}}' "$tag" | sed 's/.*@//')"
  [[ "$new" =~ @sha256:[0-9a-f]{64}$ ]] || { echo "$tag has no fingerprint. Leaving it."; return 1; }
  # Versions are dropped some day, and then newer copies simply stop coming (as caddy:2.8 did). Said once a month
  made="$(date -d "$(docker image inspect -f '{{.Created}}' "$tag")" +%s 2>/dev/null || echo 0)"
  if [ "$made" -gt 1500000000 ] && [ $(( $(date +%s) - made )) -gt $((120 * 86400)) ] && [ "$(cat "$STATE/told-${tag%%:*}" 2>/dev/null)" != "$(date +%Y-%m)" ]; then
    date +%Y-%m > "$STATE/told-${tag%%:*}"
    tell "${tag%%:*} may no longer get updates" "The newest $tag is more than 4 months old. The version Momento uses may no longer get security fixes, and needs to be moved to a newer one in the code."
  fi
  if [ "$new" = "$now" ]; then echo "$tag: already the newest."; return 1; fi
  if grep -qxF "$new" "$STATE/rejected" 2>/dev/null; then echo "$tag: the newest one didn't work before. Waiting for the next."; return 1; fi
}

# Something is already wrong: changing more would only confuse it
if ! api_ok || ! web_ok; then
  tell "Automatic updates are waiting" "Momento didn't answer as it should before the weekly update of Node and Caddy, so nothing was changed."; exit 1
fi
failed=0

# ---- Caddy ----
old="$CADDY_IMAGE"
if newer "$old"; then
  echo "Caddy: trying $new"
  export CADDY_IMAGE="$new"
  if ! docker compose run --rm --no-deps -T caddy caddy validate --config /etc/caddy/Caddyfile > /dev/null 2>&1; then
    export CADDY_IMAGE="$old"; reject "$new" "it doesn't accept the web server's settings"
  elif docker compose up -d --no-build --no-deps caddy && wait_for web_ok; then
    keep CADDY_IMAGE "$new"; echo "Caddy is up to date."
  else
    export CADDY_IMAGE="$old"; docker compose up -d --no-build --no-deps caddy
    if wait_for web_ok; then reject "$new" "the website or the API didn't answer"; else echo "$new" >> "$STATE/rejected"; tell "Momento needs a look" "An update of Caddy was undone, but Momento still doesn't answer."; failed=1; fi
  fi
fi

# ---- Node (the API's image is built again on it) ----
old="$NODE_IMAGE"
if newer "$old"; then
  echo "Node: trying $new"
  id="$(docker compose ps -q api)"
  oldBuild="$(docker inspect -f '{{.Image}}' "$id")"; name="$(docker inspect -f '{{.Config.Image}}' "$id")"
  export NODE_IMAGE="$new"
  # The running build gets a second name first: the new one takes over $name, and Docker throws away a build without a
  # name, so there would be nothing to go back to
  spare=momento-api:before
  back() { export NODE_IMAGE="$old"; docker tag "$spare" "$name"; }
  if ! docker tag "$oldBuild" "$spare"; then
    export NODE_IMAGE="$old"; failed=1
    tell "An automatic update was skipped" "The running API couldn't be set aside to go back to, so Node wasn't updated. It is tried again next week. If this email comes again, run sudo momento-update."
  elif ! docker compose build api > /dev/null 2>&1; then
    # (often just the network: tried again next week)
    back; echo "The API couldn't be built on it. Trying again next week."; failed=1
  elif ! same_code; then
    back; echo "Newer code arrived meanwhile. Trying again next week."
  # first only loaded, next to the running one: everything it needs must start on this Node
  elif ! timeout 120 docker compose run --rm --no-deps -T api node --input-type=module -e "await import('./src/app.js'); process.exit(0)" > /dev/null 2>&1; then
    back; reject "$new" "the API doesn't load on it"
  elif docker compose up -d --no-build --no-deps api && wait_for api_ok && wait_for web_ok; then
    keep NODE_IMAGE "$new"; echo "Node is up to date."
  else
    back; docker compose up -d --no-build --no-deps api
    if wait_for api_ok; then reject "$new" "the API didn't answer"; else echo "$new" >> "$STATE/rejected"; tell "Momento needs a look" "An update of Node was undone, but the API still doesn't answer."; failed=1; fi
  fi
fi

docker rmi momento-api:before > /dev/null 2>&1 || true
docker image prune -f > /dev/null
exit $failed
