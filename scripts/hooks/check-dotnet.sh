#!/usr/bin/env bash
# Verify formatting of the backend solution; no-op until it exists.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
sln=backend/SCMS.slnx
[ -f "$sln" ] || exit 0
dotnet format "$sln" --verify-no-changes || {
  echo "pre-push: run 'dotnet format $sln' and commit the result" >&2; exit 1; }
