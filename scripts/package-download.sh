#!/usr/bin/env bash
# Packages a built lancade-server as a download that needs no Node, laid out like the repo:
#   npm run build:js && scripts/package-download.sh <lancade-server> <archive> [out-dir]
#
# <archive> is a .tar.gz, or a .zip for Windows, with everything under lancade/, the program's
# root folder:
#   lancade-server              lancade-server.exe on Windows
#   VERSION                     <short commit> <commit date, ISO 8601>
#   games.config.json           read at each start
#   frontend/dist/
#   data/words/                 the word lists read at runtime
#   docs/games/, docs/videos/, docs/icon.png   the guides and videos, served with OFFLINE_HOST=true
set -euo pipefail

[[ $# -ge 2 && -x "$1" && "$2" =~ \.(tar\.gz|zip)$ ]] ||
  { echo "Usage: $0 <built lancade-server> <archive>.tar.gz|.zip [out-dir]" >&2; exit 1; }
BINARY=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
NAME=$2
OUT=$(mkdir -p "${3:-download}" && cd "${3:-download}" && pwd)
ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

cd "$ROOT"
[[ -f frontend/dist/index.html ]] || { echo "Build first (npm run build:js)" >&2; exit 1; }

STAGE="$WORK/lancade"
mkdir -p "$STAGE/frontend" "$STAGE/data" "$STAGE/docs"
cp -a "$BINARY" "$STAGE/"
cp -a games.config.json "$STAGE/"
cp -a frontend/dist "$STAGE/frontend/"
cp -a data/words "$STAGE/data/"
cp -a docs/games docs/videos docs/icon.png "$STAGE/docs/"
echo "$(git rev-parse --short HEAD) $(git log -1 --format=%cI)" > "$STAGE/VERSION"

rm -f "$OUT/$NAME"
if [[ "$NAME" == *.zip ]] && command -v cygpath > /dev/null; then
  # Git Bash on Windows: Windows' own tar (bsdtar), which the README extracts it with.
  "$(cygpath -S)/tar.exe" -a -cf "$OUT/$NAME" -C "$WORK" lancade
elif [[ "$NAME" == *.zip ]]; then
  (cd "$WORK" && zip -qrX "$OUT/$NAME" lancade)
else
  # GNU tar and bsdtar (macOS) name the owner differently. COPYFILE_DISABLE keeps out macOS's ._ files.
  if [[ "$(tar --version)" == *'GNU tar'* ]]; then owner=(--owner=0 --group=0); else owner=(--uid 0 --gid 0); fi
  COPYFILE_DISABLE=1 tar -C "$WORK" "${owner[@]}" -czf "$OUT/$NAME" lancade
fi
echo "Packaged $OUT/$NAME ($(cat "$STAGE/VERSION"), $(du -h "$OUT/$NAME" | cut -f1))"
