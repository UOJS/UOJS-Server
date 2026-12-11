#!/bin/sh
# Starts UOJS on Linux: run ./start-uojs.sh in the UOJS folder.
# Press Ctrl+C to stop UOJS: every shard saves first.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo
  echo "Node.js is not installed, or this shell cannot find it."
  echo "Install the current LTS from https://nodejs.org (or NodeSource or nvm), then start UOJS again."
  echo "Your distribution's own Node package may lack the TypeScript support UOJS needs."
  echo
  exit 1
fi
# jemalloc, where it is installed, in place of the system's malloc: Linux's own keeps memory a shard has
# freed, and a busy shard uses a few hundred megabytes less under jemalloc. Every shard inherits it.
# Install it with your package manager (libjemalloc2 on Debian and Ubuntu, jemalloc on Fedora and Arch).
# UOJS_JEMALLOC=off starts UOJS without it, and so does an LD_PRELOAD already set to something.
# Debian's and Ubuntu's folders are looked in (x86_64-linux-gnu, aarch64-linux-gnu, arm-linux-gnueabihf...),
# then Fedora's, Arch's and a library built by hand. One is used only if Node loads it without complaint:
# another architecture's, installed beside this one's, is passed over.
if [ -z "${LD_PRELOAD:-}" ] && [ "${UOJS_JEMALLOC:-}" != "off" ]; then
  for lib in /usr/lib/*-linux-gnu*/libjemalloc.so.2 /usr/lib64/libjemalloc.so.2 \
    /usr/lib/libjemalloc.so.2 /usr/local/lib/libjemalloc.so.2; do
    if [ -f "$lib" ] && said=$(NODE_OPTIONS= LD_PRELOAD="$lib" node -e '' 2>&1) && [ -z "$said" ]; then
      echo "Using jemalloc ($lib)."
      LD_PRELOAD="$lib"
      export LD_PRELOAD
      break
    fi
  done
fi
exec node server/launch.mjs "$@"
