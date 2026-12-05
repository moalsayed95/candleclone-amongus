#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
npm --prefix frontend ci
npm --prefix frontend run build
uv sync --project backend --frozen
exec uv run --project backend uvicorn backend.main:app --host 0.0.0.0 --port "${PORT:-8765}" --workers 1 --ws-max-size 4096
