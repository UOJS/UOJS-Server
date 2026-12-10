#!/bin/sh
# Starts UOJS on Linux: run ./start-uojs.sh in the UOJS folder.
# Press Ctrl+C to stop UOJS: every shard saves first.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo
  echo "Node.js is not installed, or this shell cannot find it."
  echo "Install the current LTS from https://nodejs.org (or your distribution's packages), then start UOJS again."
  echo
  exit 1
fi
exec node server/launch.mjs "$@"
