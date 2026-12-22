#!/usr/bin/env bash
# Packages a built, pruned checkout as the runtime bundle LANcade beacons install:
#   npm ci && npm run build && npm prune --omit=dev && scripts/package-bundle.sh [out-dir]
#
# lancade-bundle.tar.gz (everything under lancade/) and lancade-bundle.tar.gz.sha256:
#   VERSION                     <short commit> <commit date, ISO 8601>
#   games.config.json, package.json, node_modules/ (runtime dependencies only)
#   data/                       the categories and word lists
#   backend/ and shared/        package.json and dist/, plus shared/constants.json
#   frontend/dist/
#   docs/games/, docs/videos/, docs/icon.png   the guides and videos, served with OFFLINE_HOST=true
set -euo pipefail

OUT=$(mkdir -p "${1:-bundle}" && cd "${1:-bundle}" && pwd)
ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

cd "$ROOT"
[[ -f backend/dist/server.js && -f frontend/dist/index.html ]] || { echo "Build first (npm run build)" >&2; exit 1; }

STAGE="$WORK/lancade"
mkdir -p "$STAGE/frontend" "$STAGE/docs"
cp -a games.config.json package.json node_modules data "$STAGE/"
for pkg in backend shared; do
  mkdir -p "$STAGE/$pkg"
  cp -a "$pkg/package.json" "$pkg/dist" "$STAGE/$pkg/"
done
cp -a shared/constants.json "$STAGE/shared/"
cp -a frontend/dist "$STAGE/frontend/"
cp -a docs/games docs/videos docs/icon.png "$STAGE/docs/"
# Workspace links point at the source tree; keep only the ones the bundle has.
find "$STAGE/node_modules" -maxdepth 2 -type l | while read -r link; do
  [[ -e "$link" ]] || rm "$link"
done
echo "$(git rev-parse --short HEAD) $(git log -1 --format=%cI)" > "$STAGE/VERSION"

tar -C "$WORK" --owner=0 --group=0 -czf "$OUT/lancade-bundle.tar.gz" lancade
(cd "$OUT" && sha256sum lancade-bundle.tar.gz > lancade-bundle.tar.gz.sha256)
echo "Packaged $OUT/lancade-bundle.tar.gz ($(cat "$STAGE/VERSION"), $(du -h "$OUT/lancade-bundle.tar.gz" | cut -f1))"
