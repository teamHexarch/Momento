#!/bin/bash
# Fetches the newest built website into /opt/momento-www, which Caddy serves (Caddyfile). GitHub builds the site and
# keeps a copy on the "site" branch each time it publishes (.github/workflows/pages.yml); this takes that copy, so
# website changes still go live by themselves. Run every 2 minutes by the momento-site timer (deploy/update.sh), or by
# hand: sudo systemctl start momento-site
# It runs as its own user (momento-site), which can write nowhere but /opt/momento-www. Who can change the website this
# way is exactly who can push to the GitHub repository, as with GitHub Pages.
set -euo pipefail
WWW=${WWW:-/opt/momento-www}
REPO=${REPO:-https://github.com/teamHexarch/Momento.git}
mkdir -p "$WWW"

new="$(git ls-remote "$REPO" refs/heads/site | cut -f1)"
if [ -z "$new" ]; then echo "No built site on GitHub yet (the site branch)."; exit 0; fi
if [ -f "$WWW/version" ] && [ "$(cat "$WWW/version")" = "$new" ] && [ -f "$WWW/current/index.html" ]; then exit 0; fi

next="$WWW/$new"
rm -rf "$next"
# (core.symlinks=false: a link in the branch arrives as a plain file; and any link that still appears is refused, so
# nothing here ever reads or writes through one to somewhere else on the server)
git clone -q -c core.symlinks=false --depth 1 --branch site "$REPO" "$next"
rm -rf "$next/.git"
if [ -n "$(find "$next" -type l -print -quit)" ]; then echo "The built site holds a link; keeping the current one."; rm -rf "$next"; exit 1; fi
if [ ! -f "$next/index.html" ]; then echo "The built site has no index.html; keeping the current one."; rm -rf "$next"; exit 1; fi

# A page already open may still ask for the last version's files: those from the past week stay
if [ -d "$WWW/current/_next/static" ]; then
  (cd "$WWW/current/_next/static" && find . -type f -mtime -7 -print0 | while IFS= read -r -d '' f; do
    [ -e "$next/_next/static/$f" ] || { mkdir -p "$next/_next/static/$(dirname "$f")"; cp -p "$f" "$next/_next/static/$f"; }
  done)
fi

# Switched in one step
ln -sfn "$(basename "$next")" "$WWW/current.new"
mv -Tf "$WWW/current.new" "$WWW/current"
echo "$new" > "$WWW/version"
# the two newest copies are kept
# (|| true: on the first fetch there is no older copy, grep finds nothing, and pipefail would end the script as failed)
find "$WWW" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %p\n' | sort -rn | cut -d' ' -f2- | { grep -v "^$next$" || true; } | tail -n +2 | xargs -r rm -rf
echo "Website updated to ${new:0:7}."
