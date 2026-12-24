#!/usr/bin/env bash
# Adds the three demo videos to their posts (run after demo-community.sql). Videos are re-encoded to fit
# the 4 MB post limit. Usage: DATABASE_URL=<owner url> bash prisma/seed/demo-community-media.sh
set -euo pipefail
dir="$(cd "$(dirname "$0")" && pwd)/media"
for pair in 01:biogas 02:fish_pond 03:fish_with_crop; do
  id="00000000-0000-4000-8000-0000000c10${pair%%:*}"
  file="$dir/${pair#*:}.mp4"
  { printf '\\set data `base64 -w0 %q`\n' "$file"
    printf 'UPDATE community_posts SET "imageData" = decode(:'"'"'data'"'"', '"'"'base64'"'"'), "imageMime" = '"'"'video/mp4'"'"' WHERE id = '"'"'%s'"'"';\n' "$id"
  } | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q
done
echo "Demo community videos added."
