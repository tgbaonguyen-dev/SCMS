#!/usr/bin/env bash
# Lint and type-check the frontend when it changed.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)/frontend"
if [ ! -d node_modules ]; then
  echo "pre-push: run 'cd frontend && npm install' once" >&2
  exit 1
fi
npm run --silent lint
npx --no-install tsc -b
