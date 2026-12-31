#!/usr/bin/env bash
# Builds the app and packs one download per system into release/.
# Needs Node.js 22+, Go 1.22+ and zip.
set -euo pipefail
cd "$(dirname "$0")"
root=$PWD
name=worldbuilding-visualizer

(cd web && npm ci --no-fund --no-audit && npm run build)
mkdir -p server/ui && cp web/dist/index.html server/ui/index.html
(cd server && go vet ./... && go test ./...)

rm -rf release && mkdir release

# download name | Go system | Go processor | program name | instructions
while IFS='|' read -r download os arch program guide; do
  folder="release/tmp/$name"
  mkdir -p "$folder"
  (cd server && CGO_ENABLED=0 GOOS=$os GOARCH=$arch go build -trimpath -ldflags="-s -w" -o "$root/$folder/$program" .)
  cp "docs/$guide" "$folder/START HERE.txt"
  cp LICENSE THIRD-PARTY-NOTICES.txt "$folder/"
  (cd release/tmp && zip -qr9 "../$name-$download.zip" "$name")
  rm -r release/tmp
done <<'LIST'
windows|windows|amd64|Worldbuilding Visualizer.exe|start-windows.txt
mac-apple-silicon|darwin|arm64|Worldbuilding Visualizer|start-mac.txt
mac-intel|darwin|amd64|Worldbuilding Visualizer|start-mac.txt
linux|linux|amd64|worldbuilding-visualizer|start-linux.txt
LIST

cp web/dist/index.html "release/$name.html"
ls -lh release
