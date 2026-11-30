#!/usr/bin/env bash
# add-photo.sh — מוסיף תמונה אחת לאתר (מקטין, שומר, ומוסיף לנתונים)
#
#   tools/add-photo.sh <קובץ תמונה> <מזהה תחנה> "כיתוב לתמונה" ["תיאור ל-alt"]
#
#   tools/add-photo.sh ~/Downloads/20261129_153012.jpg windmill "הטחנה בשקיעה"
#
# מזהה התמונה נגזר משם הקובץ (HHMMSS), וזה גם מה שקובע את סדר התמונות בגלריה.
# אם התמונה כבר קיימת — הסקריפט יעצור ולא ידרוס.
#
# דרוש: ImageMagick (פקודת convert) + perl.

set -euo pipefail

if [ $# -lt 3 ]; then
  sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'
  exit 1
fi

SRC="$1"
STOP="$2"
CAPTION="$3"
ALT="${4:-$CAPTION}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IM="${IM_CMD:-convert}"

if [ ! -f "$SRC" ]; then
  echo "לא נמצא קובץ: $SRC" >&2
  exit 1
fi

command -v "$IM" >/dev/null 2>&1 || { echo "חסר ImageMagick (convert)." >&2; exit 1; }

BASE="$(basename "$SRC")"
BASE="${BASE%.*}"
ID="$(printf '%s' "$BASE" | grep -oE '[0-9]{6}$' || true)"

if [ -z "$ID" ]; then
  echo "לא הצלחתי לגזור שעה משם הקובץ ($BASE)." >&2
  echo "שנה את השם ל־20261129_HHMMSS.jpg ונסה שוב." >&2
  exit 1
fi

if grep -qE "^${ID}\b" "$ROOT/data/photos.tsv" 2>/dev/null || [ -f "$ROOT/photos/full/$ID.jpg" ]; then
  echo "כבר קיימת תמונה עם המזהה $ID. שנה שם קובץ או הוסף אותה ידנית." >&2
  exit 1
fi

mkdir -p "$ROOT/photos/full" "$ROOT/photos/thumb"

"$IM" "$SRC" -auto-orient -resize '1600x1600>' -strip -interlace Plane \
  -sampling-factor 4:2:0 -quality 82 "$ROOT/photos/full/$ID.jpg"
"$IM" "$SRC" -auto-orient -resize '520x520>' -strip -interlace Plane \
  -quality 76 "$ROOT/photos/thumb/$ID.jpg"

printf '%s\t%s\t%s\t%s\n' "$ID" "$STOP" "$CAPTION" "$ALT" >> "$ROOT/data/photos.tsv"
LC_ALL=C sort -o "$ROOT/data/photos.tsv" "$ROOT/data/photos.tsv"

perl "$ROOT/tools/build-data.pl"

echo "נוסף: $ID  →  תחנה $STOP"
echo "פתחו מחדש את index.html (או רעננו) כדי לראות."
