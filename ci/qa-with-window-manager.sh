#!/usr/bin/env bash
set -euo pipefail
openbox > "$RUNNER_TEMP/hear-window-manager.log" 2>&1 &
qa_wm_pid=$!
trap 'kill "$qa_wm_pid" 2>/dev/null || true; wait "$qa_wm_pid" 2>/dev/null || true' EXIT
node ci/qa-direct.mjs
