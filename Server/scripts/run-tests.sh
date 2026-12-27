#!/bin/bash
# Momento's server tests (audit B2). The "Server tests" GitHub Action (.github/workflows/server-tests.yml) runs this
# on every push to main and every pull request; `sudo momento-update` only deploys a commit whose run passed.
# Locally, from Momento/Server: npm test. The list of tests is in scripts/runTests.js.
set -euo pipefail
[ -f package.json ] && [ -d src ] || { echo "Run this from Momento/Server"; exit 2; }
exec node scripts/runTests.js "$@"
