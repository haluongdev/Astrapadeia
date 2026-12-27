"""Unit tests for Student Phase 4 — Socratic 3-Step Hint Ladder in Python ai_service.

Compatible with both `python -m unittest` (zero extra deps inside .venv) and `pytest`.
"""

import unittest
from pydantic import ValidationError

from app.chat.chat import ChatRequest
from app.chat.chat_service import build_socratic_hint_instruction


class TestSocraticHintLadder(unittest.TestCase):
    def test_chat_request_accepts_valid_hint_levels_and_rejects_invalid(self) -> None:
        req_none = ChatRequest(message="Hỏi về hàm số")
        self.assertIsNone(req_none.hint_level)

        for lvl in (1, 2, 3):
            req = ChatRequest(message="Hỏi gợi ý", hint_level=lvl)
            self.assertEqual(req.hint_level, lvl)

        with self.assertRaises(ValidationError):
            ChatRequest(message="Hỏi gợi ý sai", hint_level=0)  # type: ignore[arg-type]

        with self.assertRaises(ValidationError):
            ChatRequest(message="Hỏi gợi ý sai", hint_level=4)  # type: ignore[arg-type]

    def test_build_socratic_hint_instruction_progressive_levels(self) -> None:
        self.assertEqual(build_socratic_hint_instruction(None, False), "")

        step1 = build_socratic_hint_instruction(1, False)
        self.assertIn("BƯỚC 1 (NHẮC CÔNG THỨC & ĐỊNH LÝ)", step1)
        self.assertIn("TUYỆT ĐỐI KHÔNG", step1)

        step2 = build_socratic_hint_instruction(2, False)
        self.assertIn("BƯỚC 2 (GỢI Ý BƯỚC GIẢI ĐẦU TIÊN)", step2)
        self.assertIn("BƯỚC BIẾN ĐỔI ĐẦU TIÊN", step2)
        self.assertIn("TUYỆT ĐỐI KHÔNG tiết lộ đáp án đúng", step2)

        step3 = build_socratic_hint_instruction(3, False)
        self.assertIn("BƯỚC 3 (GIẢI THÍCH LỖI SAI CHI TIẾT)", step3)
        self.assertIn("LaTeX", step3)

    def test_build_socratic_hint_instruction_caps_level_3_during_exam_mode(self) -> None:
        capped = build_socratic_hint_instruction(3, True)
        self.assertIn("BƯỚC 2 (GỢI Ý BƯỚC GIẢI ĐẦU TIÊN)", capped)
        self.assertIn("TUYỆT ĐỐI KHÔNG tiết lộ đáp án đúng", capped)
        self.assertNotIn("BƯỚC 3", capped)


if __name__ == "__main__":
    unittest.main()
