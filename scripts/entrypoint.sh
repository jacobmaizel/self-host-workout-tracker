#!/bin/sh
set -eu

if [ "$#" -eq 2 ] && [ "$1" = node ] && [ "$2" = server.js ]; then
  node scripts/database.mjs migrate
fi

exec "$@"
