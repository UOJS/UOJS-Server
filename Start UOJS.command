#!/bin/sh
# Starts UOJS on macOS: double-click this file in Finder, or run it in a terminal.
# Press Ctrl+C in this window to stop UOJS: every shard saves first.
cd "$(dirname "$0")" || exit 1
# Where the Node.js installer and Homebrew put node, should this shell not have them.
PATH="$PATH:/usr/local/bin:/opt/homebrew/bin"
if ! command -v node >/dev/null 2>&1; then
  echo
  echo "Node.js is not installed, or this window cannot find it."
  echo "Install the current LTS from https://nodejs.org, then start UOJS again."
  echo
  exit 1
fi
exec node server/launch.mjs "$@"
