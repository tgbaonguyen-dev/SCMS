#!/usr/bin/env bash
# Rebuild generated docs; fail on reference errors or stale generated files.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)/docs"
py=$(command -v python3 || command -v python)

if ! out=$("$py" build.py vi 2>&1); then
  echo "$out" >&2
  echo "pre-push: docs/build.py vi failed" >&2
  exit 1
fi

if [ ! -d tools/node_modules ]; then
  echo "pre-push: ERD generators need their dependencies; run 'cd docs/tools && npm install' once" >&2
  exit 1
fi
node tools/split_dbml.js >/dev/null
node tools/gen_db_readme.js >/dev/null

stale=$(git status --porcelain -- SRS-SCMS-VI.md db/modules db/README.md)
if [ -n "$stale" ]; then
  echo "pre-push: generated docs were out of date and have been rebuilt:" >&2
  echo "$stale" >&2
  echo "  commit them, then push again" >&2
  exit 1
fi
