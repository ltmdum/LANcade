[.[] | select(.tag_name | startswith("bundle-"))]
| sort_by(.created_at) | reverse
| ([.[] | select(any(.assets[]; .name == "lancade-bundle.tar.gz.minisig"))][:2] | map(.tag_name)) as $signed
| .[10:][]
| .tag_name
| select(. as $tag | any($signed[]; . == $tag) | not)
