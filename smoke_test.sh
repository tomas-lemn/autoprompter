#!/usr/bin/env bash
# smoke_test.sh — Phase 5 end-to-end backend smoke test
# Prerequisites: backend running at http://localhost:8000
# Usage: chmod +x smoke_test.sh && ./smoke_test.sh
set -e
BASE=http://localhost:8000

echo "=== 1. Health check ==="
curl -sf "$BASE/health" | python3 -c "import sys,json; d=json.load(sys.stdin); assert d['status']=='ok', d; print('OK:', d)"

echo "=== 2. Create agent ==="
SESSION=$(curl -sf -X POST "$BASE/api/v1/agent" \
  -H "Content-Type: application/json" \
  -d '{"input_description":"a math question","output_description":"a numeric answer","mission":"You are a math tutor."}' \
  | python3 -c "import sys,json; d=json.load(sys.stdin); print(d['session_id'])")
echo "session_id: $SESSION"

echo "=== 3. Chat: unknown session returns 404 ==="
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE/api/v1/chat" \
  -H "Content-Type: application/json" \
  -d '{"session_id":"00000000-0000-0000-0000-000000000000","agent_input":"hello"}')
[ "$STATUS" = "404" ] && echo "OK: 404 for unknown session" || { echo "FAIL: expected 404, got $STATUS"; exit 1; }

echo "=== 4. Chat: model field accepted (null) ==="
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE/api/v1/chat" \
  -H "Content-Type: application/json" \
  -d '{"session_id":"00000000-0000-0000-0000-000000000000","agent_input":"hello","model":null}')
[ "$STATUS" = "404" ] && echo "OK: model:null accepted (not 422)" || { echo "FAIL: expected 404 (schema OK), got $STATUS"; exit 1; }

echo "=== 5. Chat: model field accepted (string) ==="
STATUS=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$BASE/api/v1/chat" \
  -H "Content-Type: application/json" \
  -d "{\"session_id\":\"00000000-0000-0000-0000-000000000000\",\"agent_input\":\"hello\",\"model\":\"openrouter/google/gemini-2.0-flash-lite:free\"}")
[ "$STATUS" = "404" ] && echo "OK: model string accepted (not 422)" || { echo "FAIL: expected 404 (schema OK), got $STATUS"; exit 1; }

echo ""
echo "All backend smoke tests passed."
echo "Run SMOKE_CHECKLIST.md items manually to verify frontend features."
