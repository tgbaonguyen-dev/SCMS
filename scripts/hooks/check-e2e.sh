#!/usr/bin/env bash
# Lint and type-check the E2E project (its own npm project, installed separately from frontend/) when it changed.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)/e2e"
if [ ! -d node_modules ]; then
  echo "pre-push: run 'cd e2e && npm ci' once" >&2
  exit 1
fi
npm run --silent lint
npm run --silent typecheck
