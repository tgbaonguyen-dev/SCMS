#!/usr/bin/env bash
# Rebuild generated docs; fail on reference errors or stale generated files.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)/docs"
py=$(command -v python3 || command -v python)

"$py" build.py vi || { echo "pre-push: docs/build.py vi failed (see output above)" >&2; exit 1; }
if [ -d tools/node_modules ]; then
  node tools/split_dbml.js >/dev/null
  node tools/gen_db_readme.js >/dev/null
else
  echo "pre-push: ERD check requires dependencies; run 'cd docs/tools && npm install' once" >&2
  exit 1
fi

stale=$(git status --porcelain -- SRS-SCMS-VI.md db/modules db/README.md)
if [ -n "$stale" ]; then
  echo "pre-push: generated docs were out of date and have been rebuilt:" >&2
  echo "$stale" >&2
  echo "  commit them, then push again" >&2
  exit 1
fi
