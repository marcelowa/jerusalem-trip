#!/usr/bin/env bash
# build-route.sh — מחשב מחדש את קו ההליכה על המפה (data/route.poly)
#
# הסקריפט שולח את קואורדינטות העצירות מ־data/stops.tsv לשרת ניתוב הולכי רגל
# (OSRM) ומקבל חזרה פוליליין של המסלול לפי שבילים אמיתיים.
#
#   tools/build-route.sh          # ואז perl tools/build-data.pl
#
# דרוש חיבור לרשת. הנתיב עובר דרך שער ציון (נקודת ביניים) בין משכנות שאננים לעיר העתיקה.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/data/route.poly"
ZION="35.22963,31.77235"   # שער ציון — lon,lat

coords="$(awk -F'\t' 'NF >= 9 && $7 ~ /^-?[0-9]+(\.[0-9]+)?$/ && $8 ~ /^-?[0-9]+(\.[0-9]+)?$/ { printf "%s,%s;", $8, $7 }' "$ROOT/data/stops.tsv" | sed 's/;$//')"

if [ -z "$coords" ]; then
  echo "לא נמצאו קואורדינטות ב־data/stops.tsv" >&2
  exit 1
fi

# מכניסים את שער ציון בין העצירה האחרונה במשכנות שאננים לזו שבעיר העתיקה
coords="$(printf '%s' "$coords" | sed "s/;35.23140,31.77535/;$ZION;35.23140,31.77535/")"

url="https://routing.openstreetmap.de/routed-foot/route/v1/foot/${coords}?geometries=polyline&overview=full&steps=false"
echo "שולח בקשה ל־OSRM…"
curl -sS -A "jerusalem-trip-site/1.0" "$url" -o /tmp/route.json

code="$(perl -ne 'print $1 if /"code":"([^"]+)"/' /tmp/route.json)"
if [ "$code" != "Ok" ]; then
  echo "OSRM החזיר: ${code:-שגיאה}" >&2
  exit 1
fi

perl -ne 'if (/"geometry":"([^"]+)"/) { my $g = $1; $g =~ s/\\\\/\\/g; print $g }' /tmp/route.json > "$OUT"
printf "נכתב %s (%d תווים)\n" "$OUT" "$(wc -c < "$OUT")"
echo "עכשיו: perl tools/build-data.pl"
