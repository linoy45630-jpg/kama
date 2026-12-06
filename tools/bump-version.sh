#!/bin/sh
# מעדכן את מספר הגרסה בכתובות הקבצים ב-index.html, כדי שדפדפנים לא יטענו קבצים ישנים מהמטמון.
# להריץ לפני כל העלאה לגיטהאב:  sh tools/bump-version.sh
cd "$(dirname "$0")/.." || exit 1
V=$(date +%Y%m%d%H%M)
sed -i.bak -E "s/\?v=[^\"]*\"/?v=$V\"/g" index.html && rm -f index.html.bak
echo "version $V"
