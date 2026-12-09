#!/bin/zsh
# ساخت «استودیو.app» در ریشه‌ی پروژه. برنامه فقط scripts/open-studio.sh را اجرا می‌کند.
cd "${0:A:h}/.." || exit 1
ROOT="$PWD"
rm -rf "استودیو.app"
osacompile -o "استودیو.app" -e "do shell script quoted form of \"$ROOT/scripts/open-studio.sh\" & \" > /dev/null 2>&1 &\""
echo "ساخته شد: $ROOT/استودیو.app"
