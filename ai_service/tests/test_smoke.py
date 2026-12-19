import os
os.environ.setdefault("DATABASE_URL", "sqlite://")
from app.rag.rag_service import build_context
from app.chat.chat_service import GREETING, FOLLOWUP
from app.quiz.document_quiz import _normalize_mcq, _normalize_true_false, _normalize_short_answer


def test_build_context_limits():
    ctx, used = build_context([{"text": "a" * 5000, "ten_tai_lieu": "T"}, {"text": "b" * 5000, "ten_tai_lieu": "T"}], 6000)
    assert len(ctx) < 6300 and len(used) == 2


def test_greeting_and_followup():
    assert GREETING.match("Xin chào!") and not GREETING.match("Xin chào, đạo hàm là gì?")
    assert FOLLOWUP.search("giải thích thêm cái này")


def test_quiz_three_formats_schema():
    mcq = _normalize_mcq(
        {"noi_dung": "1+1=?", "phuong_an": ["1", "2", "3", "4"], "dap_an": "B", "muc_do": "biet", "loi_giai": "2"},
        "DOC_1", "biet"
    )
    assert mcq["dinh_dang_cau"] == "nhieu_lua_chon" and mcq["dap_an_dung"] == {"index": 1, "dap_an": "B"} and mcq["da_duyet"] is False

    tf = _normalize_true_false(
        {"noi_dung": "Xét hàm số", "menh_de": ["a", "b", "c", "d"], "dap_an_menh_de": {"a": True, "b": False, "c": True, "d": False}},
        "DOC_1", "hieu"
    )
    assert tf["dinh_dang_cau"] == "dung_sai" and len(tf["du_lieu_cau_hoi"]["menh_de"]) == 4 and tf["da_duyet"] is False

    sa = _normalize_short_answer(
        {"noi_dung": "Tính tích phân", "gia_tri": "6", "don_vi": ""},
        "DOC_1", "van_dung"
    )
    assert sa["dinh_dang_cau"] == "tra_loi_ngan" and sa["dap_an_dung"] == {"gia_tri": "6"} and sa["da_duyet"] is False


def test_real_model_call_exists_and_strict_tf_parsing():
    from app.quiz.quiz_generator import _real_model_call
    from app.quiz.quiz_prompt_builder import _extract_concepts_from_text

    assert callable(_real_model_call)

    # String "false" must parse to False (not Python truthy True)
    tf_str = _normalize_true_false(
        {
            "noi_dung": "Xét hàm số bậc ba",
            "menh_de": ["Mệnh đề 1", "Mệnh đề 2", "Mệnh đề 3", "Mệnh đề 4"],
            "dap_an_menh_de": {"a": "true", "b": "false", "c": "đúng", "d": "sai"},
        },
        "DOC_1",
        "hieu",
    )
    assert tf_str is not None
    assert tf_str["dap_an_dung"]["menh_de"] == {"a": True, "b": False, "c": True, "d": False}

    # Missing answer key must be rejected instead of fabricating alternating True/False
    tf_missing = _normalize_true_false(
        {
            "noi_dung": "Thiếu đáp án d",
            "menh_de": ["Mệnh đề 1", "Mệnh đề 2", "Mệnh đề 3", "Mệnh đề 4"],
            "dap_an_menh_de": {"a": True, "b": False, "c": True},
        },
        "DOC_1",
        "hieu",
    )
    assert tf_missing is None

    # Vietnamese diacritics preserved in concept extraction
    concepts = _extract_concepts_from_text("Đạo hàm hàm số đồng biến nghịch biến đạo hàm hàm số")
    assert any("đạo hàm" in c or "đồng biến" in c for c in concepts)
