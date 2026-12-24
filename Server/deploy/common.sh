# What update.sh and image-update.sh share. Sourced from the deploy folder; it runs nothing by itself.
CONFIG="${MOMENTO_CONFIG:-/opt/momento-config}"    # the server's own settings
STATE="${MOMENTO_STATE:-/var/lib/momento}"         # what these scripts remember
REPO_DIR="${MOMENTO_REPO:-/opt/momento}"
LOCK="${MOMENTO_LOCK:-/run/lock/momento-deploy.lock}"

# Which address(es) Caddy gets HTTPS certificates for, e.g. "api.hexarch.org" or "aws-api.hexarch.org, api.hexarch.org"
API_DOMAINS="$(sed 's/[[:space:]]//g; s/,/, /g' "$CONFIG/domains")"
SITE_DOMAIN="http://site.invalid"
if [ -s "$CONFIG/site-domain" ]; then SITE_DOMAIN="$(sed 's/[[:space:]]//g; s/,/, /g' "$CONFIG/site-domain")"; fi

# The exact Node and Caddy images to run: the newest ones image-update.sh tried and kept, or else the ones named in the
# code. The kept one counts only while the code names the same version: moving the code to, say, node:24 wins.
image() {  # name, the image the code names
  local kept=""
  [ -f "$STATE/images" ] && kept="$(sed -n "s/^$1=//p" "$STATE/images" | tail -1)"
  if [[ "$kept" =~ ^[a-z]+:[A-Za-z0-9._-]+@sha256:[0-9a-f]{64}$ ]] && [ "${kept%@*}" = "${2%@*}" ]; then echo "$kept"; else echo "$2"; fi
}
NODE_IMAGE="$(image NODE_IMAGE "$(sed -n 's/^ARG NODE_IMAGE=//p' ../Dockerfile)")"
CADDY_IMAGE="$(image CADDY_IMAGE "$(sed -n 's/.*image: ${CADDY_IMAGE:-\([^}]*\)}.*/\1/p' docker-compose.yml)")"
export API_DOMAINS SITE_DOMAIN NODE_IMAGE CADDY_IMAGE

# Does the API answer /api/health from inside its container?
api_ok() {
  docker compose exec -T api node -e "fetch('http://127.0.0.1:8080/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" > /dev/null 2>&1
}
