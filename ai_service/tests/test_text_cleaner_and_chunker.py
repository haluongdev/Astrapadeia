"""Unit tests cho Bước 1: text_cleaner.py & chunker.py (Tiếng Việt THPT + công thức LaTeX + page markers)."""
import hashlib
import os
import numpy as np

os.environ.setdefault("DATABASE_URL", "sqlite://")

from app.core.text_cleaner import clean_text, is_heading, is_structural_label
from app.ingest import chunker


class _DeterministicOfflineEmbedder:
    """Embedder nhẹ chạy offline cho unit test, không gọi mạng và không load PyTorch."""

    def encode(self, sentences, batch_size=64, show_progress_bar=False, normalize_embeddings=True):
        dim = 64
        mat = np.zeros((len(sentences), dim), dtype=np.float32)
        for row, txt in enumerate(sentences):
            for tok in str(txt).lower().split():
                h = int.from_bytes(hashlib.blake2b(tok.encode("utf-8"), digest_size=4).digest(), "little")
                mat[row, h % dim] += 1.0
            norm = np.linalg.norm(mat[row])
            if norm > 0:
                mat[row] /= norm
        return mat


def test_clean_text_preserves_latex_math_and_paragraph_breaks():
    raw = """--- Page 1 ---
Chương I: Ứng dụng đạo hàm để khảo sát hàm số

### 1. Dấu hiệu xét tính đơn điệu
Cho hàm số $y = f(x)$ xác định và có đạo hàm trên khoảng $K$:
- Đồng biến: $f'(x) \\ge 0, \\forall x \\in K$ và dấu bằng chỉ xảy ra tại hữu hạn điểm.
- Hàm phân thức $y = \\frac{ax+b}{cx+d}$ có đạo hàm:

$$y' = \\frac{ad - bc}{(cx + d)^2}$$

--- Page 2 ---
Bài 2: Nguyên hàm và Tích phân xác định
Công thức cơ bản: $\\int_a^b f(x)\\,dx = F(b) - F(a)$ với mọi hàm liên tục trên $[a; b]$.
Phản ứng xà phòng hóa: RCOOR' + NaOH -> RCOONa + R'OH.
Phương trình dao động điều hòa: $x = A\\cos(\\omega t + \\varphi)$."""

    cleaned = clean_text(raw)

    # 1. Phải giữ nguyên công thức inline & block LaTeX và phương trình Hóa/Lý
    assert "$y = f(x)$" in cleaned
    assert r"$$y' = \frac{ad - bc}{(cx + d)^2}$$" in cleaned
    assert r"$\int_a^b f(x)\,dx = F(b) - F(a)$" in cleaned
    assert "RCOOR' + NaOH -> RCOONa + R'OH" in cleaned
    assert r"$x = A\cos(\omega t + \varphi)$" in cleaned

    # 2. Phải giữ nguyên ngắt đoạn \n\n (không bị \s{2,} phá thành dấu cách)
    assert "\n\n" in cleaned

    # 3. Phải giữ nguyên page markers __PGNUM_N__
    assert "__PGNUM_1__" in cleaned
    assert "__PGNUM_2__" in cleaned


def test_remove_headers_footers_exempts_thpt_structural_labels_and_headings():
    raw = """Tài liệu ôn thi nội bộ 2026
Chương I: Khảo sát hàm số
Ví dụ
Tính đạo hàm của hàm số $y = x^3 - 3x + 1$ trên tập xác định.
Lời giải
Ta có $y' = 3x^2 - 3 = 0 \\Leftrightarrow x = \\pm 1$.
Chú ý
Học sinh cần kiểm tra tập xác định trước khi kết luận.

Tài liệu ôn thi nội bộ 2026
Ví dụ
Tìm tiệm cận đứng của hàm phân thức $y = \\frac{2x+1}{x-1}$.
Lời giải
Vì nghiệm mẫu là $x = 1$ nên đường tiệm cận đứng là $x = 1$.
Chú ý
Không kết luận hàm đồng biến trên hợp hai khoảng rời nhau.

Tài liệu ôn thi nội bộ 2026
Ví dụ
Tính tích phân $\\int_0^1 2x\\,dx$.
Lời giải
Nguyên hàm là $x^2$, thay cận được kết quả bằng $1$.
Chú ý
Luôn kiểm tra cận trên và cận dưới khi đổi biến số."""

    cleaned = clean_text(raw)

    # Header lặp 3 lần phải bị xóa
    assert "Tài liệu ôn thi nội bộ 2026" not in cleaned
    # Nhãn cấu trúc lặp >= 3 lần phải được giữ nguyên
    assert cleaned.count("Ví dụ") == 3
    assert cleaned.count("Lời giải") == 3
    assert cleaned.count("Chú ý") == 3
    assert is_structural_label("Ví dụ")
    assert is_structural_label("Lời giải:")
    assert is_structural_label("**Ghi nhớ:**")
    assert is_heading("Chương I: Khảo sát hàm số")
    assert is_heading("Bài 2: Tích phân")
    assert is_heading("### 1. Định nghĩa")


def test_vietnamese_short_words_not_filtered_as_noise():
    # Câu tiếng Việt bình thường có rất nhiều từ 2 chữ cái (ta, có, số, đo, ở, vị, đó, là, độ, và, từ)
    vn_sentence = "Và ta có số đo góc ở vị trí đó là độ lớn của lực từ và từ trường."
    assert not chunker._is_noise(vn_sentence)
    # Nhưng rác OCR rời rạc toàn ký tự đơn lẻ vẫn phải bị lọc
    ocr_garbage = "a b c d e f g h i j"
    assert chunker._is_noise(ocr_garbage)


def test_chunk_text_preserves_vietnamese_headings_pages_and_formulas(monkeypatch):
    monkeypatch.setattr(chunker, "_get_embedder", lambda *a, **kw: _DeterministicOfflineEmbedder())
    chunker._chunker_singleton = None

    raw = """--- Page 1 ---
Chương I: Ứng dụng đạo hàm

Cho hàm số $y = f(x)$ có đạo hàm trên khoảng $K$. Nếu $f'(x) \\ge 0$ với mọi $x \\in K$ và $f'(x) = 0$ tại hữu hạn điểm thì hàm số đồng biến trên $K$. Với hàm phân thức $y = \\frac{ax+b}{cx+d}$, đạo hàm là $y' = \\frac{ad-bc}{(cx+d)^2}$.

--- Page 2 ---
Bài 2: Tích phân xác định

Cho $F(x)$ là một nguyên hàm của hàm số $f(x)$ liên tục trên đoạn $[a; b]$. Khi đó tích phân từ $a$ đến $b$ được tính bằng công thức $\\int_a^b f(x)\\,dx = F(b) - F(a)$. Phương pháp đổi biến và từng phần giúp giải nhanh các bài toán diện tích hình phẳng."""

    cleaned = clean_text(raw)
    chunks = chunker.chunk_text(cleaned, source_type="pdf")

    assert len(chunks) >= 2
    joined = "\n".join(c["text"] for c in chunks)

    # Không còn rò rỉ placeholder __PGNUM_ trong text cuối
    assert "__PGNUM_" not in joined
    # Công thức LaTeX được giữ nguyên
    assert r"$y' = \frac{ad-bc}{(cx+d)^2}$" in joined
    assert r"$\int_a^b f(x)\,dx = F(b) - F(a)$" in joined
    # Trích xuất đúng số trang page_start / page_end
    pages = [(c["page_start"], c["page_end"]) for c in chunks]
    assert any(ps == 1 for ps, _ in pages)
    assert any(pe == 2 for _, pe in pages)
    # Heading tiếng Việt được nhận diện thay vì rơi về "General Content"
    headings = [c["heading"] for c in chunks]
    assert any("Chương I" in h or "Bài 2" in h for h in headings)
