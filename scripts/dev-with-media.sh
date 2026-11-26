#!/usr/bin/env bash
set -euo pipefail

gateway_pid=""
cleanup() {
  if [[ -n "$gateway_pid" ]]; then kill "$gateway_pid" 2>/dev/null || true; fi
}
trap cleanup EXIT INT TERM

if ! python3 - <<'PY'
import socket
s=socket.socket(); s.settimeout(.3)
try: s.connect(("127.0.0.1",8787))
except OSError: raise SystemExit(1)
finally: s.close()
PY
then
  python3 scripts/open_media_gateway.py &
  gateway_pid="$!"
fi

next dev
