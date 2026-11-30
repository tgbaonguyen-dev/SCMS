#!/usr/bin/env bash
# Verify formatting once a .NET solution exists; no-op until then.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
sln=$(ls *.sln 2>/dev/null | head -n1 || true)
[ -z "$sln" ] && exit 0
dotnet format "$sln" --verify-no-changes || {
  echo "pre-push: run 'dotnet format $sln' and commit the result" >&2; exit 1; }
