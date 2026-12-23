#!/usr/bin/env bash
# Packages a built lancade-server as a download that needs no Node, laid out like the repo:
#   npm run build && scripts/package-download.sh <lancade-server> <archive name> [out-dir]
#
# <archive name>.tar.gz (everything under lancade/, the program's root folder):
#   lancade-server
#   VERSION                     <short commit> <commit date, ISO 8601>
#   games.config.json           read at each start
#   frontend/dist/
#   data/words/                 the word lists read at runtime
#   docs/games/, docs/videos/, docs/icon.png   the guides and videos, served with OFFLINE_HOST=true
set -euo pipefail

[[ $# -ge 2 && -x "$1" ]] || { echo "Usage: $0 <built lancade-server> <archive name> [out-dir]" >&2; exit 1; }
BINARY=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
NAME=$2
OUT=$(mkdir -p "${3:-download}" && cd "${3:-download}" && pwd)
ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

cd "$ROOT"
[[ -f frontend/dist/index.html ]] || { echo "Build first (npm run build)" >&2; exit 1; }

STAGE="$WORK/lancade"
mkdir -p "$STAGE/frontend" "$STAGE/data" "$STAGE/docs"
cp -a "$BINARY" "$STAGE/lancade-server"
cp -a games.config.json "$STAGE/"
cp -a frontend/dist "$STAGE/frontend/"
cp -a data/words "$STAGE/data/"
cp -a docs/games docs/videos docs/icon.png "$STAGE/docs/"
echo "$(git rev-parse --short HEAD) $(git log -1 --format=%cI)" > "$STAGE/VERSION"

tar -C "$WORK" --owner=0 --group=0 -czf "$OUT/$NAME.tar.gz" lancade
echo "Packaged $OUT/$NAME.tar.gz ($(cat "$STAGE/VERSION"), $(du -h "$OUT/$NAME.tar.gz" | cut -f1))"
