#!/bin/zsh
# باز کردن استودیو مثل یک برنامه‌ی مک: اگر سرور خاموش است روشنش می‌کند،
# بعد صفحه را در یک پنجره‌ی جدا (بدون نوار آدرس و زبانه) باز می‌کند.
cd "${0:A:h}/.." || exit 1
export PATH="$HOME/.local/node/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
URL="http://localhost:4173"

if ! curl -s -o /dev/null --max-time 1 "$URL"; then
  LOG_DIR="$HOME/Library/Application Support/studio"
  mkdir -p "$LOG_DIR"
  nohup npm start >> "$LOG_DIR/server.log" 2>&1 &
  for i in {1..40}; do
    curl -s -o /dev/null --max-time 1 "$URL" && break
    sleep 0.25
  done
fi

if [ -d "/Applications/Google Chrome.app" ]; then
  open -na "Google Chrome" --args --app="$URL" --window-size=1100,900
else
  open "$URL"
fi
