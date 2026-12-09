#!/usr/bin/env bash
# Rebuild generated docs; fail on reference errors or stale generated files.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)/docs"

# A command on PATH can be a Windows Store alias instead of a working interpreter.
py=
for candidate in python3 python; do
  if "$candidate" -c 'import sys; sys.exit(sys.version_info < (3, 10))' >/dev/null 2>&1; then
    py=$candidate
    break
  fi
done
if [ -z "$py" ]; then
  echo "pre-push: docs build requires Python 3.10 or newer on PATH" >&2
  exit 1
fi

if ! out=$("$py" -X utf8 tools/build.py vi 2>&1); then
  echo "$out" >&2
  echo "pre-push: docs/tools/build.py vi failed" >&2
  exit 1
fi

if [ ! -d tools/node_modules ]; then
  echo "pre-push: ERD generators need their dependencies; run 'cd docs/tools && npm install' once" >&2
  exit 1
fi
node tools/split_dbml.js >/dev/null
node tools/gen_db_readme.js >/dev/null

latest_db=$(ls -1d db/v* 2>/dev/null | sort -V | tail -n1)
stale=$(git status --porcelain -- requirements/SRS-SCMS-VI.md "$latest_db/modules" "$latest_db/README.md")
if [ -n "$stale" ]; then
  echo "pre-push: generated docs were out of date and have been rebuilt:" >&2
  echo "$stale" >&2
  echo "  commit them, then push again" >&2
  exit 1
fi
