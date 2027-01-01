#!/usr/bin/env bash
# Checks the runtime, the build, the Claude Desktop config and the latest log.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "=== Runtime ==="
echo "node $(node -v 2>/dev/null || echo 'not found')"
echo "pnpm $(pnpm -v 2>/dev/null || echo 'not found (run: corepack enable)')"

echo "=== VirtualDJ ==="
APP="/Applications/VirtualDJ.app"
if [[ -d "$APP" ]]; then echo "VirtualDJ $(defaults read "$APP/Contents/Info" CFBundleShortVersionString 2>/dev/null)"; else echo "$APP not found"; fi
if pgrep -x VirtualDJ >/dev/null 2>&1; then echo "VirtualDJ is running"; else echo "VirtualDJ is not running"; fi
URL="${VIRTUALDJ_URL:-$(sed -n 's/^VIRTUALDJ_URL=//p' "$ROOT/.env" 2>/dev/null | tail -n 1)}"
URL="${URL:-http://127.0.0.1:80}"
ANSWER="$(curl -s -m 5 -o /dev/null -w '%{http_code} %{content_type}' "${URL%/}/query?script=get_version")"
case "$ANSWER" in
  *html*) echo "Another program answers at $URL. Give the plugin a free port" ;;
  200*) echo "Network Control answers at $URL" ;;
  401*|403*) echo "Network Control answers at $URL and asks for the password" ;;
  000*) echo "Nothing answers at $URL. Turn on the Network Control plugin (docs/INSTALLATION.md), or set VIRTUALDJ_URL" ;;
  *) echo "$URL answers HTTP $ANSWER, so it may be another program" ;;
esac

echo "=== Server ==="
if [[ -f "$ROOT/dist/index.js" ]]; then node "$ROOT/dist/index.js" --version; else echo "dist/index.js is missing. Run: pnpm build"; fi

echo "=== Claude Desktop config ==="
CFG="$HOME/Library/Application Support/Claude/claude_desktop_config.json"
if grep -q '"virtualdj"' "$CFG" 2>/dev/null; then echo "virtualdj is configured"; else echo "no \"virtualdj\" server entry"; fi

echo "=== Logs ==="
LATEST="$(ls -t "$ROOT"/logs/*.log 2>/dev/null | head -n 1)"
if [[ -n "$LATEST" ]]; then echo "$LATEST"; tail -n 5 "$LATEST"; else echo "no logs yet"; fi
