#!/bin/bash
# Checks deploy/Caddyfile before it reaches the server: that Caddy accepts it, and that the website block sends the
# right headers for each kind of file. Run by the "Server tests" GitHub Action (needs Docker).
set -euo pipefail
cd "$(dirname "$0")"
# (::error:: lines show on the run's page on GitHub, which can be read without signing in; the log can't)
trap 'echo "::error::test-caddy.sh stopped at line $LINENO: $BASH_COMMAND"' ERR
# (the same image as on the server)
img="$(sed -n 's/.*image: ${CADDY_IMAGE:-\(caddy:[^}]*\)}.*/\1/p' docker-compose.yml)"
[ -n "$img" ]
d="$(mktemp -d)"

# ---- site-update.sh: takes the "site" branch, switches in one step, keeps the last version's files for open pages ----
git init -q --bare "$d/repo.git"
publish() {  # $1: the page's words, $2: a built file's name
  rm -rf "$d/build"; mkdir -p "$d/build/_next/static"; echo "$1" > "$d/build/index.html"; echo x > "$d/build/_next/static/$2"
  (cd "$d/build" && git init -q -b site && git add -A && git -c user.name=t -c user.email=t@example.invalid commit -qm v && git push -qf "$d/repo.git" site)
}
fetch() { WWW="$d/fetched" REPO="file://$d/repo.git" bash site-update.sh; }
publish one a.js; fetch
[ "$(cat "$d/fetched/current/index.html")" = one ] || { echo "FAIL first fetch"; exit 1; }
publish two b.js; fetch
[ "$(cat "$d/fetched/current/index.html")" = two ] && [ -f "$d/fetched/current/_next/static/a.js" ] && [ -f "$d/fetched/current/_next/static/b.js" ] || { echo "FAIL second fetch"; exit 1; }
publish three c.js; fetch; fetch
[ "$(cat "$d/fetched/current/index.html")" = three ] && [ "$(find "$d/fetched" -mindepth 1 -maxdepth 1 -type d | wc -l)" -le 2 ] || { echo "FAIL third fetch"; exit 1; }
# a link in the branch never becomes a link on the server
rm -rf "$d/build"; mkdir -p "$d/build"; echo four > "$d/build/index.html"; ln -s /etc "$d/build/_next"
(cd "$d/build" && git init -q -b site && git add -A && git -c user.name=t -c user.email=t@example.invalid commit -qm v && git push -qf "$d/repo.git" site)
fetch || true
[ -z "$(find "$d/fetched/" -mindepth 2 -type l -print -quit)" ] && [ ! -e "$d/fetched/current/_next/passwd" ] || { echo "FAIL a link got through"; exit 1; }
echo "ok   site-update.sh"

site="$d/www/current"
mkdir -p "$site/_next/static" "$site/assets"
echo home > "$site/index.html"; echo albums > "$site/albums.html"; echo gone > "$site/404.html"
echo a > "$site/_next/static/a.js"; echo b > "$site/assets/api.js"; echo c > "$site/assets/icon.png"

docker run --rm -v "$PWD/Caddyfile:/etc/caddy/Caddyfile:ro" -e API_DOMAINS=http://api.invalid $img caddy validate --config /etc/caddy/Caddyfile
docker rm -f momento-caddy-test > /dev/null 2>&1 || true
docker run -d --name momento-caddy-test -p 8081:8081 -p 8083:80 -v "$PWD/Caddyfile:/etc/caddy/Caddyfile:ro" -v "$d/www:/srv/www:ro" \
  -e SITE_DOMAIN=http://:8081 -e API_DOMAINS=http://:8082 $img > /dev/null
trap 'docker logs momento-caddy-test 2>&1 | tail -20; docker rm -f momento-caddy-test > /dev/null' EXIT
for _ in $(seq 1 30); do curl -fs http://localhost:8081/ > /dev/null && break; sleep 1; done

fail=0
expect() {  # path, status, text that must be in the headers
  head="$(curl -s -o /dev/null -D - "http://localhost:8081$1" | tr -d '\r')"
  if grep -q "^HTTP/[0-9.]* $2" <<< "$head" && grep -qi -- "$3" <<< "$head"; then echo "ok   $1: $2, $3"; else echo "::error::FAIL $1: wanted $2 and '$3'"; echo "$head"; fail=1; fi
}
expect /                     200 "cache-control: no-cache"
expect /albums               200 "strict-transport-security: max-age=31536000; includeSubDomains"
expect /albums               200 "content-security-policy: frame-ancestors 'self'"
expect /albums               200 "x-content-type-options: nosniff"
expect /_next/static/a.js    200 "cache-control: public, max-age=31536000, immutable"
expect /assets/api.js        200 "cache-control: public, max-age=600"
expect /assets/icon.png      200 "cache-control: public, max-age=2592000"
expect /nothing-here         404 "x-frame-options: SAMEORIGIN"
# invite links go to the API (not found here: there is none in this test, so the answer is a bad gateway, not a file or a 404)
expect /s/ABC1234            502 "x-frame-options: SAMEORIGIN"
expect /g/ABCDEFGH12         502 "x-frame-options: SAMEORIGIN"
# the content delivery network fetches over plain http under the server's own name: the same website, with its headers
head="$(curl -s -o /dev/null -D - -H 'Host: ec2-1-2-3-4.ap-southeast-2.compute.example' http://localhost:8083/albums | tr -d '\r')"
if grep -q '^HTTP/[0-9.]* 200' <<< "$head" && grep -qi 'x-frame-options: SAMEORIGIN' <<< "$head"; then echo "ok   the network's plain-http fetch gets the website"; else echo "::error::FAIL the network's plain-http fetch"; echo "$head"; fail=1; fi
# ... and under the real name (a named site, not just "any name"): answered with the website, not sent back to https
docker run -d --name momento-caddy-name -p 8084:80 -v "$PWD/Caddyfile:/etc/caddy/Caddyfile:ro" -v "$d/www:/srv/www:ro" \
  -e SITE_DOMAIN=site.test -e API_DOMAINS=http://:8082 $img > /dev/null
trap 'docker logs momento-caddy-name 2>&1 | tail -20; docker rm -f momento-caddy-name > /dev/null 2>&1; docker logs momento-caddy-test 2>&1 | tail -20; docker rm -f momento-caddy-test > /dev/null' EXIT
for _ in $(seq 1 30); do curl -s -o /dev/null -H 'Host: site.test' http://localhost:8084/ && break; sleep 1; done
head="$(curl -s -o /dev/null -D - -H 'Host: site.test' http://localhost:8084/albums | tr -d '\r')"
if grep -q '^HTTP/[0-9.]* 200' <<< "$head"; then echo "ok   plain http under the real name gets the website (no redirect)"; else echo "::error::FAIL plain http under the real name"; echo "$head"; fail=1; fi
[ "$(curl -s http://localhost:8081/nothing-here)" = gone ] && echo "ok   the 404 page is the site's" || { echo "::error::FAIL the 404 page"; fail=1; }
exit $fail
