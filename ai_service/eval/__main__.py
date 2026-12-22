"""Cho phép chạy trực tiếp `python -m eval ...` từ thư mục `ai_service/`."""

from .runner import main

if __name__ == "__main__":
    raise SystemExit(main())
