#!/usr/bin/env python3
"""CLI entrypoint đa nền tảng chạy RAG Evaluation Pipeline tự động trong local & CI (Mục 3.1).

Ví dụ:
  # CI offline (0 API key, kiểm tra Retrieval + Guardrails Regression Gate):
  python scripts/run-rag-eval.py --mode offline --judge heuristic

  # Đo baseline thật trên PostgreSQL + Gemini LLM-as-a-Judge (không làm fail exit code):
  python scripts/run-rag-eval.py --mode live --judge llm --report-only --output-json ai_service/eval/reports/live.json --output-md ai_service/eval/reports/live.md
"""

import os
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
AI_SERVICE_DIR = ROOT_DIR / "ai_service"

if str(AI_SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(AI_SERVICE_DIR))

# Cho phép import `app.core.db` an toàn khi chạy `--mode offline` mà máy CI chưa cấu hình DATABASE_URL
if "--mode" not in sys.argv or "offline" in sys.argv:
    os.environ.setdefault("DATABASE_URL", "sqlite://")

from eval.runner import main  # noqa: E402


if __name__ == "__main__":
    raise SystemExit(main())
