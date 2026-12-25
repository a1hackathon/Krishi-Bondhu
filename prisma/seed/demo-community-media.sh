#!/usr/bin/env bash
# Adds the demo videos and photos to their posts (run after demo-community.sql). Videos are re-encoded to fit
# the 4 MB post limit. Usage: DATABASE_URL=<owner url> bash prisma/seed/demo-community-media.sh
set -euo pipefail
dir="$(cd "$(dirname "$0")" && pwd)/media"
q="'"
# post:file:mime — the first file of a post goes on the post, later ones (post-N) into community_post_media.
for entry in 01:biogas.mp4:video/mp4 02:fish_pond.mp4:video/mp4 03:fish_with_crop.mp4:video/mp4 \
             09:post09-1.webp:image/webp 09:post09-2.webp:image/webp 17:post17-1.webp:image/webp \
             26:post26-1.webp:image/webp 26:post26-2.webp:image/webp 26:post26-3.webp:image/webp; do
  IFS=: read -r post file mime <<<"$entry"
  id="00000000-0000-4000-8000-0000000c10$post"
  position=$(sed -nE 's/.*-([0-9]+)\.[a-z0-9]+$/\1/p' <<<"$file"); position=$(( ${position:-1} - 1 ))
  { printf '\\set data `base64 -w0 %q`\n' "$dir/$file"
    if [ "$position" -eq 0 ]; then
      printf 'UPDATE community_posts SET "imageData" = decode(:%sdata%s, %sbase64%s), "imageMime" = %s%s%s WHERE id = %s%s%s;\n' "$q" "$q" "$q" "$q" "$q" "$mime" "$q" "$q" "$id" "$q"
    else
      printf 'INSERT INTO community_post_media ("postId", "position", "mime", "data") VALUES (%s%s%s, %s, %s%s%s, decode(:%sdata%s, %sbase64%s)) ON CONFLICT ("postId", "position") DO UPDATE SET "mime" = EXCLUDED."mime", "data" = EXCLUDED."data";\n' "$q" "$id" "$q" "$position" "$q" "$mime" "$q" "$q" "$q" "$q" "$q"
    fi
  } | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q
done
echo "Demo community videos and photos added."
