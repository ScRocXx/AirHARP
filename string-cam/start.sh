#!/bin/sh
cd "$(dirname "$0")"
if command -v python3 >/dev/null; then exec python3 serve.py "$@"; fi
exec npx --yes serve -l 5173 .
