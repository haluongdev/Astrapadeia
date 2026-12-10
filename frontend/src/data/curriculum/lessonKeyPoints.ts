// Thư mục dữ liệu kiến thức trọng tâm chi tiết theo đầu mục & hình ảnh minh họa (có nguồn)
// Được đồng bộ với Backend QTND tại backend/storage/app/curriculum/lesson_knowledge.json
import type { LessonKeyPoint } from '../../types';

export const LESSON_KEY_POINTS: Record<string, LessonKeyPoint[]> = {
  "BG_TOAN_KSHS_01": [
    {
      "id": "BG_TOAN_KSHS_01_KP_1",
      "order": 1,
      "title": "Dấu hiệu xét tính đơn điệu (Tài liệu DPAD - Mục 260-265)",
      "category": "khai_niem",
      "content": "Cho hàm số $y = f(x)$ xác định và có đạo hàm trên khoảng $K$:\n- **Đồng biến:** $f'(x) > 0, \\forall x \\in K$ (hoặc $f'(x) \\ge 0$ và dấu bằng chỉ xảy ra tại hữu hạn điểm thuộc $K$). Đồ thị đi lên từ trái qua phải.\n- **Nghịch biến:** $f'(x) < 0, \\forall x \\in K$ (hoặc $f'(x) \\le 0$ và dấu bằng chỉ xảy ra tại hữu hạn điểm thuộc $K$). Đồ thị đi xuống từ trái qua phải.\n- **Lưu ý kết luận:** Khi hàm số đơn điệu trên nhiều khoảng rời nhau, phân cách bằng chữ *\"và\"* hoặc dấu phẩy (ví dụ: $(-\\infty; 0)$ và $(2; +\\infty)$), không dùng kí hiệu $\\cup$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/34/Extrema_example_original.svg/640px-Extrema_example_original.svg.png",
        "caption": "Minh họa tính đơn điệu, cực đại, cực tiểu và điểm uốn trên đồ thị hàm số",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Extrema_example_original.svg"
      }
    },
    {
      "id": "BG_TOAN_KSHS_01_KP_2",
      "order": 2,
      "title": "Cực trị của hàm số (Mục 269-278)",
      "category": "phuong_phap",
      "content": "- **Điều kiện cần (Định lí Fermat):** Nếu $f(x)$ đạt cực trị tại $x_0$ và có đạo hàm tại $x_0$ thì $f'(x_0) = 0$. Tuy nhiên tại điểm mà $f'(x)$ **không xác định** nhưng $f(x)$ vẫn **liên tục** và $f'(x)$ đổi dấu qua $x_0$ thì $x_0$ vẫn là điểm cực trị.\n- **Quy tắc đổi dấu đạo hàm cấp 1:**\n  - $f'(x)$ đổi dấu từ **dương sang âm** khi qua $x_0 \\Rightarrow x_0$ là **điểm cực đại**.\n  - $f'(x)$ đổi dấu từ **âm sang dương** khi qua $x_0 \\Rightarrow x_0$ là **điểm cực tiểu**.\n- **Hàm phân thức $y = \\frac{ax+b}{cx+d}$ ($ad-bc \\neq 0$):** Luôn đơn điệu trên từng khoảng xác định và **không có cực trị**.\n- **Số cực trị của $|f(x)|$:** Bằng (số cực trị của $f(x)$) $+$ (số nghiệm đơn/bội lẻ của $f(x) = 0$).",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_KSHS_01_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Hàm số đồng biến trên (a; b) ⟺ f'(x) ≥ 0, ∀x ∈ (a; b) và f'(x) = 0 tại hữu hạn điểm",
        "Hàm bậc 3 y = ax³ + bx² + cx + d đơn điệu trên R ⟺ b² - 3ac ≤ 0 (với a ≠ 0)",
        "Cực trị hàm bậc 3: Có 2 điểm cực trị ⟺ y' = 0 có 2 nghiệm phân biệt (b² - 3ac > 0)",
        "Điều kiện cấp 2: f'(x₀) = 0 và f''(x₀) > 0 ⟹ Cực tiểu; f''(x₀) < 0 ⟹ Cực đại"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_KSHS_01_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 1: Tính đơn điệu và cực trị của hàm số**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_KSHS_02": [
    {
      "id": "BG_TOAN_KSHS_02_KP_1",
      "order": 1,
      "title": "Định nghĩa GTLN và GTNN (Tài liệu DPAD - Mục 281-288)",
      "category": "khai_niem",
      "content": "Cho hàm số $y = f(x)$ xác định trên tập hợp $D$:\n- $M = \\max_D f(x) \\Leftrightarrow \\begin{cases} f(x) \\le M, \\forall x \\in D \\\\ \\exists x_0 \\in D: f(x_0) = M \\end{cases}$\n- $m = \\min_D f(x) \\Leftrightarrow \\begin{cases} f(x) \\ge m, \\forall x \\in D \\\\ \\exists x_1 \\in D: f(x_1) = m \\end{cases}$",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/34/Extrema_example_original.svg/640px-Extrema_example_original.svg.png",
        "caption": "Minh họa tính đơn điệu, cực đại, cực tiểu và điểm uốn trên đồ thị hàm số",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Extrema_example_original.svg"
      }
    },
    {
      "id": "BG_TOAN_KSHS_02_KP_2",
      "order": 2,
      "title": "Quy trình tìm Max – Min trên đoạn $[a; b]$",
      "category": "phuong_phap",
      "content": "Với hàm số $y = f(x)$ **liên tục** trên đoạn $[a; b]$:\n1. Tìm các điểm tới hạn $x_1, x_2, \\dots \\in (a; b)$ sao cho $f'(x_i) = 0$ hoặc $f'(x_i)$ không xác định.\n2. Tính giá trị $f(a), f(b), f(x_1), f(x_2), \\dots$\n3. Số lớn nhất là $\\max_{[a;b]} f(x)$, số nhỏ nhất là $\\min_{[a;b]} f(x)$.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_KSHS_02_KP_3",
      "order": 3,
      "title": "Tìm GTLN, GTNN trên khoảng $(a; b)$ hoặc tập tùy ý",
      "category": "phuong_phap",
      "content": "- Lập **bảng biến thiên** của $f(x)$ trên tập đang xét; lưu ý không được lấy giá trị giới hạn tại biên mở nếu đồ thị không chạm tới điểm đó.\n- Với bài toán cực trị thực tế: Đặt ẩn hợp lí kèm điều kiện xác định (ví dụ $x > 0$), thiết lập hàm mục tiêu $S(x)$ hoặc $V(x)$ rồi khảo sát bằng đạo hàm.",
      "videoTimestampSec": 405
    },
    {
      "id": "BG_TOAN_KSHS_02_KP_4",
      "order": 4,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Đoạn [a; b]: Tính f(a), f(b) và các f(x_i) với x_i ∈ (a; b) thỏa mãn f'(x_i) = 0 hoặc không xác định",
        "max_[a;b] |f(x) + m| = max{|M + m|, |N + m|} với M = max f(x), N = min f(x)",
        "Hàm nhất biến y = (ax+b)/(cx+d) liên tục trên [α; β]: max, min luôn đạt tại 2 đầu mút α và β"
      ],
      "videoTimestampSec": 640
    },
    {
      "id": "BG_TOAN_KSHS_02_KP_5",
      "order": 5,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 850
    }
  ],
  "BG_TOAN_KSHS_03": [
    {
      "id": "BG_TOAN_KSHS_03_KP_1",
      "order": 1,
      "title": "Tiệm cận ngang và Tiệm cận đứng (Mục 289-297)",
      "category": "khai_niem",
      "content": "- **Đường tiệm cận ngang:** $y = y_0$ là TCN của đồ thị $y=f(x)$ nếu $\\lim_{x \\to +\\infty} f(x) = y_0$ hoặc $\\lim_{x \\to -\\infty} f(x) = y_0$. Một hàm số có tối đa **2 tiệm cận ngang**.\n- **Đường tiệm cận đứng:** $x = x_0$ là TCĐ nếu một trong bốn giới hạn một bên tại $x_0$ ($x_0^+, x_0^-$) bằng $+\\infty$ hoặc $-\\infty$. Với hàm phân thức $P(x)/Q(x)$, nghiệm của mẫu phải **không đồng thời bị triệt tiêu hết bậc ở tử**.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/34/Extrema_example_original.svg/640px-Extrema_example_original.svg.png",
        "caption": "Minh họa tính đơn điệu, cực đại, cực tiểu và điểm uốn trên đồ thị hàm số",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Extrema_example_original.svg"
      }
    },
    {
      "id": "BG_TOAN_KSHS_03_KP_2",
      "order": 2,
      "title": "Tiệm cận xiên — Trọng tâm chương trình lớp 12",
      "category": "phuong_phap",
      "content": "Đường thẳng $y = ax + b$ ($a \\neq 0$) là tiệm cận xiên khi $\\lim_{x \\to +\\infty}[f(x) - (ax+b)] = 0$ (hoặc khi $x \\to -\\infty$).\n- **Mẹo chia đa thức cho hàm bậc 2 / bậc 1:** Phân tích $y = \\frac{ax^2+bx+c}{mx+n} = (Ax + B) + \\frac{R}{mx+n}$ ($m \\neq 0$). Nếu $R \\neq 0$ thì đường thẳng $y = Ax + B$ chính là **tiệm cận xiên**, và $x = -\\frac{n}{m}$ là **tiệm cận đứng**.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_KSHS_03_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Tiệm cận ngang y = y₀ ⟺ lim(x→+∞) f(x) = y₀ hoặc lim(x→-∞) f(x) = y₀",
        "Tiệm cận đứng x = x₀ ⟺ ít nhất một trong các giới hạn một bên lim(x→x₀⁺) hoặc lim(x→x₀⁻) bằng ±∞",
        "Tiệm cận xiên y = ax + b (a ≠ 0) ⟺ lim(x→±∞) [f(x) - (ax + b)] = 0",
        "Xác định a, b: a = lim(x→±∞) f(x)/x; b = lim(x→±∞) [f(x) - ax]"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_KSHS_03_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_KSHS_04": [
    {
      "id": "BG_TOAN_KSHS_04_KP_1",
      "order": 1,
      "title": "Sơ đồ khảo sát chương trình THPT mới (Mục 299-302)",
      "category": "khai_niem",
      "content": "1. **Tập xác định $D$.**\n2. **Sự biến thiên:** Tính $y'$, giải $y'=0$, tìm giới hạn tại vô cực & đường tiệm cận (nếu có), lập **bảng biến thiên**, kết luận khoảng đồng biến/nghịch biến và cực trị.\n3. **Đồ thị:** Tìm giao điểm với $Ox, Oy$, tâm đối xứng (nếu có) và vẽ đường cong trơn đi qua các điểm đặc biệt.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/34/Extrema_example_original.svg/640px-Extrema_example_original.svg.png",
        "caption": "Minh họa tính đơn điệu, cực đại, cực tiểu và điểm uốn trên đồ thị hàm số",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Extrema_example_original.svg"
      }
    },
    {
      "id": "BG_TOAN_KSHS_04_KP_2",
      "order": 2,
      "title": "Nhận diện nhanh dấu hệ số từ đồ thị (Mục 299d, 301d, 302e)",
      "category": "phuong_phap",
      "content": "- **Hàm bậc 3:** Nhánh cuối đi lên $\\Rightarrow a > 0$; đi xuống $\\Rightarrow a < 0$. Giao trục tung $(0; d)$ cho dấu $d$. Vị trí 2 cực trị $x_1, x_2$ đối với trục tung dùng Vi-ét: $x_1+x_2 = -2b/(3a)$, $x_1 x_2 = c/(3a)$.\n- **Hàm bậc 1/bậc 1:** $y' = \\frac{ad-bc}{(cx+d)^2}$. Hai nhánh đi lên $\\Rightarrow ad - bc > 0$; đi xuống $\\Rightarrow ad - bc < 0$. Giao tiệm cận xác định dấu $a/c$ và $-d/c$.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_KSHS_04_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Hàm bậc 3 y = ax³+bx²+cx+d: Tâm đối xứng I có hoành độ x_I = -b/(3a) (nghiệm y'' = 0)",
        "Hàm nhất biến y = (ax+b)/(cx+d): Tâm đối xứng I(-d/c; a/c) — giao 2 tiệm cận",
        "Hàm bậc 2 / bậc 1: Tâm đối xứng I là giao điểm của tiệm cận đứng và tiệm cận xiên"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_KSHS_04_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_KSHS_05": [
    {
      "id": "BG_TOAN_KSHS_05_KP_1",
      "order": 1,
      "title": "Mô hình hóa thực tế bằng đạo hàm",
      "category": "khai_niem",
      "content": "- **Bài toán vận tốc – gia tốc:** Quãng đường $s(t)$ có vận tốc tức thời $v(t) = s'(t)$ và gia tốc $a(t) = v'(t) = s''(t)$.\n- **Bài toán tối ưu hóa (diện tích, thể tích, chi phí, lợi nhuận):** Thiết lập biểu thức phụ thuộc 1 biến $x$ kèm điều kiện biên thực tế, sau đó tìm $\\max/\\min$ bằng bảng biến thiên.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/34/Extrema_example_original.svg/640px-Extrema_example_original.svg.png",
        "caption": "Minh họa tính đơn điệu, cực đại, cực tiểu và điểm uốn trên đồ thị hàm số",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Extrema_example_original.svg"
      }
    },
    {
      "id": "BG_TOAN_KSHS_05_KP_2",
      "order": 2,
      "title": "Quy tắc phép biến đổi đồ thị nhanh (Mục 306-314)",
      "category": "phuong_phap",
      "content": "- **Tịnh tiến:** $f(x + a)$ dịch trái $a$ đơn vị ($a>0$); $f(x) + b$ dịch lên $b$ đơn vị ($b>0$).\n- **Trị tuyệt đối:**\n  - $y = |f(x)|$: Giữ phần trên $Ox$, lật phần dưới $Ox$ đối xứng lên trên $Ox$.\n  - $y = f(|x|)$: Giữ phần bên phải $Oy$ ($x \\ge 0$) và lấy đối xứng phần đó sang trái $Oy$.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_KSHS_05_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Hàm chẵn f(-x) = f(x) nhận Oy làm trục đối xứng; hàm lẻ f(-x) = -f(x) nhận O làm tâm đối xứng",
        "Đồ thị |f(x)|: Giữ nguyên phần nằm trên Ox, lấy đối xứng phần nằm dưới Ox qua trục Ox",
        "Đồ thị f(|x|): Giữ nguyên phần nằm bên phải Oy, bỏ phần bên trái rồi lấy đối xứng phần bên phải qua Oy",
        "Tối ưu kinh tế/hình học: Lập hàm mục tiêu f(x), tìm cực trị trên khoảng xác định"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_KSHS_05_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_HHKG_01": [
    {
      "id": "BG_TOAN_HHKG_01_KP_1",
      "order": 1,
      "title": "Vectơ trong không gian (Tài liệu DPAD - Mục 340-346)",
      "category": "khai_niem",
      "content": "- Trong không gian, ba phép toán cộng, trừ, nhân vectơ với một số thực tuân theo quy tắc tương tự mặt phẳng, bổ sung **Quy tắc hình hộp**: với hình hộp $ABCD.A'B'C'D'$, ta luôn có $\\overrightarrow{AB} + \\overrightarrow{AD} + \\overrightarrow{AA'} = \\overrightarrow{AC'}$.\n- **Trọng tâm tứ diện $ABCD$:** Điểm $G$ thỏa mãn $\\overrightarrow{GA} + \\overrightarrow{GB} + \\overrightarrow{GC} + \\overrightarrow{GD} = \\vec{0}$, và với điểm $M$ bất kì: $\\overrightarrow{MA} + \\overrightarrow{MB} + \\overrightarrow{MC} + \\overrightarrow{MD} = 4\\overrightarrow{MG}$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/83/3D_Vector.svg/480px-3D_Vector.svg.png",
        "caption": "Hệ trục tọa độ Oxyz và biểu diễn vectơ trong không gian ba chiều",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:3D_Vector.svg"
      }
    },
    {
      "id": "BG_TOAN_HHKG_01_KP_2",
      "order": 2,
      "title": "Ứng dụng bài toán cân bằng lực 3D (Mục 346)",
      "category": "phuong_phap",
      "content": "Khi vật chịu tác dụng của 3 lực căng dây không đồng phẳng (như đèn chùm, khinh khí cầu, cần cẩu), hợp lực cân bằng khi $\\vec{F}_1 + \\vec{F}_2 + \\vec{F}_3 + \\vec{P} = \\vec{0}$. Giải bằng cách đặt hệ trục hoặc phân tích theo 3 cạnh xuất phát từ đỉnh.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_HHKG_01_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Quy tắc hình hộp: Vectơ AB + AD + AA' = AC'",
        "Trọng tâm G của tứ diện ABCD: GA + GB + GC + GD = 0",
        "Tích vô hướng: a·b = |a|·|b|·cos(a, b); a ⊥ b ⟺ a·b = 0",
        "Hợp lực tổng hợp trong vật lí: F = F₁ + F₂ + F₃"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_HHKG_01_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 6: Vectơ trong không gian và Các phép toán vectơ**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_HHKG_02": [
    {
      "id": "BG_TOAN_HHKG_02_KP_1",
      "order": 1,
      "title": "Hệ tọa độ Đề-các vuông góc Oxyz (Mục 347-349)",
      "category": "khai_niem",
      "content": "Gồm ba trục $Ox, Oy, Oz$ đôi một vuông góc tại gốc $O$ với 3 vectơ đơn vị tương ứng $\\vec{i}=(1;0;0)$, $\\vec{j}=(0;1;0)$, $\\vec{k}=(0;0;1)$.\n- Điểm $M$ có tọa độ $(x; y; z) \\Leftrightarrow \\overrightarrow{OM} = x\\vec{i} + y\\vec{j} + z\\vec{k}$.\n- Với $A(x_A; y_A; z_A)$ và $B(x_B; y_B; z_B)$: $\\overrightarrow{AB} = (x_B - x_A;\\ y_B - y_A;\\ z_B - z_A)$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/83/3D_Vector.svg/480px-3D_Vector.svg.png",
        "caption": "Hệ trục tọa độ Oxyz và biểu diễn vectơ trong không gian ba chiều",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:3D_Vector.svg"
      }
    },
    {
      "id": "BG_TOAN_HHKG_02_KP_2",
      "order": 2,
      "title": "Điểm thuộc đối tượng đặc biệt & Hình chiếu nhanh (Mục 353-356)",
      "category": "phuong_phap",
      "content": "- **Thuộc trục $Ox, Oy, Oz$:** Thiếu tọa độ nào thì thành phần đó bằng $0$ (ví dụ $M \\in Ox \\Rightarrow M(x; 0; 0)$).\n- **Thuộc mặt phẳng $(Oxy)$:** Có dạng $(x; y; 0)$.\n- **Mẹo ghi nhớ hình chiếu & đối xứng:** *Chiếu lên cái gì giữ nguyên thành phần đó, còn lại bằng $0$; đối xứng qua cái gì giữ nguyên thành phần đó, còn lại đổi dấu.*",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_HHKG_02_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "u = x·i + y·j + z·k ⟺ u = (x; y; z)",
        "Điểm M(x; y; z): Hình chiếu lên (Oxy) là (x; y; 0), lên trục Ox là (x; 0; 0)",
        "Đối xứng M(x; y; z) qua (Oxy) là (x; y; -z), qua trục Oz là (-x; -y; z)"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_HHKG_02_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 7: Hệ trục tọa độ trong không gian Oxyz**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_HHKG_03": [
    {
      "id": "BG_TOAN_HHKG_03_KP_1",
      "order": 1,
      "title": "Biểu thức tọa độ phép toán (Mục 350-352)",
      "category": "khai_niem",
      "content": "Cho $\\vec{a}=(a_1;a_2;a_3)$ và $\\vec{b}=(b_1;b_2;b_3)$:\n- Tích vô hướng: $\\vec{a} \\cdot \\vec{b} = a_1b_1 + a_2b_2 + a_3b_3$.\n- Góc giữa 2 vectơ: $\\cos(\\vec{a}, \\vec{b}) = \\frac{a_1b_1+a_2b_2+a_3b_3}{\\sqrt{a_1^2+a_2^2+a_3^2}\\sqrt{b_1^2+b_2^2+b_3^2}}$.\n- Hai vectơ cùng phương $\\Leftrightarrow \\exists k \\in \\mathbb{R}: \\vec{a} = k\\vec{b}$ (hay $\\frac{a_1}{b_1} = \\frac{a_2}{b_2} = \\frac{a_3}{b_3}$ nếu mẫu khác $0$).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/83/3D_Vector.svg/480px-3D_Vector.svg.png",
        "caption": "Hệ trục tọa độ Oxyz và biểu diễn vectơ trong không gian ba chiều",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:3D_Vector.svg"
      }
    },
    {
      "id": "BG_TOAN_HHKG_03_KP_2",
      "order": 2,
      "title": "Tích có hướng và Ứng dụng hình học (Mục 360-363)",
      "category": "phuong_phap",
      "content": "- Tích có hướng $[\\vec{a}, \\vec{b}]$ là một **vectơ** đồng thời vuông góc với cả $\\vec{a}$ và $\\vec{b}$.\n- **Ứng dụng tính nhanh:**\n  - Diện tích tam giác $ABC$: $S_{\\triangle ABC} = \\frac{1}{2}|[\\overrightarrow{AB}, \\overrightarrow{AC}]|$.\n  - Thể tích khối hộp: $V = |[\\overrightarrow{AB}, \\overrightarrow{AD}] \\cdot \\overrightarrow{AA'}|$; Thể tích tứ diện $ABCD$: $V = \\frac{1}{6}|[\\overrightarrow{AB}, \\overrightarrow{AC}] \\cdot \\overrightarrow{AD}|$.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_HHKG_03_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "a ± b = (a₁±b₁; a₂±b₂; a₃±b₃); k·a = (ka₁; ka₂; ka₃)",
        "a·b = a₁b₁ + a₂b₂ + a₃b₃; |a| = √(a₁² + a₂² + a₃²)",
        "Trung điểm I của AB: I((x_A+x_B)/2; (y_A+y_B)/2; (z_A+z_B)/2); Trọng tâm tam giác: G = (A+B+C)/3",
        "Tích có hướng [a, b] = (a₂b₃-a₃b₂; a₃b₁-a₁b₃; a₁b₂-a₂b₁); S_ABC = (1/2)|[AB, AC]|"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_HHKG_03_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_TK_01": [
    {
      "id": "BG_TOAN_TK_01_KP_1",
      "order": 1,
      "title": "Khoảng biến thiên ($R$) (Mục 258a)",
      "category": "khai_niem",
      "content": "Cho mẫu số liệu ghép nhóm gồm $k$ nhóm $[a_1; a_2), [a_2; a_3), \\dots, [a_k; a_{k+1})$ với tần số $n_1, n_k > 0$:\n$$R = a_{k+1} - a_1$$\n- Ý nghĩa: Phản ánh sự chênh lệch lớn nhất của toàn bộ dải số liệu, dễ bị ảnh hưởng bởi **giá trị ngoại lệ**.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1a/Boxplot_vs_PDF.svg/640px-Boxplot_vs_PDF.svg.png",
        "caption": "Biểu đồ hộp (Box plot) minh họa tứ phân vị Q1, Q2, Q3 và độ phân tán",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Boxplot_vs_PDF.svg"
      }
    },
    {
      "id": "BG_TOAN_TK_01_KP_2",
      "order": 2,
      "title": "Tứ phân vị $Q_1, Q_2, Q_3$ và Khoảng tứ phân vị $\\Delta_Q$ (Mục 257c, 258b)",
      "category": "phuong_phap",
      "content": "Với cỡ mẫu $n = n_1 + n_2 + \\dots + n_k$:\n- Xác định nhóm $[u_m; u_{m+1})$ đầu tiên có tần số tích lũy $\\ge \\frac{r\\cdot n}{4}$ (với $r = 1, 2, 3$ tương ứng $Q_1, Q_2, Q_3$).\n- Khi đó $Q_r = u_m + \\frac{\\frac{r\\cdot n}{4} - C}{n_m}\\cdot (u_{m+1} - u_m)$, trong đó $C$ là tổng tần số các nhóm đứng trước nhóm chứa $Q_r$.\n- **Khoảng tứ phân vị:** $\\Delta_Q = Q_3 - Q_1$. Giá trị $x$ là **ngoại lệ** nếu $x > Q_3 + 1{,}5\\Delta_Q$ hoặc $x < Q_1 - 1{,}5\\Delta_Q$.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_TK_01_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Khoảng biến thiên: R = a_(k+1) - a₁ (hiệu đầu mút phải nhóm cuối trừ đầu mút trái nhóm đầu)",
        "Tứ phân vị thứ r (r ∈ {1, 2, 3}): Q_r = u_m + ((r·n/4 - C) / n_m)·(u_(m+1) - u_m)",
        "Khoảng tứ phân vị: Δ_Q = Q₃ - Q₁ (đo mức độ phân tán 50% số liệu ở giữa, không bị ảnh hưởng bởi ngoại lệ)"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_TK_01_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_TK_02": [
    {
      "id": "BG_TOAN_TK_02_KP_1",
      "order": 1,
      "title": "Số trung bình và Phương sai (Mục 257a, 258c)",
      "category": "khai_niem",
      "content": "Mỗi nhóm $[a_i; a_{i+1})$ được đại diện bởi trung điểm $c_i = \\frac{a_i + a_{i+1}}{2}$.\n- **Số trung bình:** $\\bar{x} = \\frac{n_1c_1 + n_2c_2 + \\dots + n_kc_k}{n}$.\n- **Phương sai:** $s^2 = \\frac{1}{n}\\sum_{i=1}^k n_i(c_i - \\bar{x})^2 = \\left(\\frac{1}{n}\\sum_{i=1}^k n_i c_i^2\\right) - \\bar{x}^2$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1a/Boxplot_vs_PDF.svg/640px-Boxplot_vs_PDF.svg.png",
        "caption": "Biểu đồ hộp (Box plot) minh họa tứ phân vị Q1, Q2, Q3 và độ phân tán",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Boxplot_vs_PDF.svg"
      }
    },
    {
      "id": "BG_TOAN_TK_02_KP_2",
      "order": 2,
      "title": "Độ lệch chuẩn ($s$) và Ý nghĩa thực tiễn",
      "category": "phuong_phap",
      "content": "- $s = \\sqrt{s^2}$ có **cùng đơn vị đo** với dữ liệu gốc.\n- Khi hai mẫu số liệu có cùng đơn vị và số trung bình xấp xỉ nhau, mẫu nào có **phương sai / độ lệch chuẩn nhỏ hơn** thì số liệu **đồng đều và ổn định hơn** (ít phân tán hơn).",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_TK_02_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Giá trị đại diện nhóm [a_i; a_(i+1)): c_i = (a_i + a_(i+1)) / 2",
        "Số trung bình cộng: x̄ = (1/n)·∑(n_i · c_i)",
        "Phương sai ghép nhóm: s² = (1/n)·∑ n_i·(c_i - x̄)² = (1/n)·∑ n_i·c_i² - (x̄)²",
        "Độ lệch chuẩn: s = √(s²)"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_TK_02_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_NT_01": [
    {
      "id": "BG_TOAN_NT_01_KP_1",
      "order": 1,
      "title": "Khái niệm và Tính chất Nguyên hàm (Mục 316-321)",
      "category": "khai_niem",
      "content": "Cho hàm số $f(x)$ xác định trên $K$. Hàm số $F(x)$ là **nguyên hàm** của $f(x)$ trên $K$ nếu $F'(x) = f(x), \\forall x \\in K$.\n- Mọi nguyên hàm đều có dạng $\\int f(x)\\,dx = F(x) + C$.\n- Tính chất tuyến tính: $\\int [k f(x) + l g(x)]\\,dx = k\\int f(x)\\,dx + l\\int g(x)\\,dx$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9f/Integral_example.svg/560px-Integral_example.svg.png",
        "caption": "Ý nghĩa hình học của tích phân xác định tính diện tích hình phẳng giới hạn bởi đồ thị",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Integral_example.svg"
      }
    },
    {
      "id": "BG_TOAN_NT_01_KP_2",
      "order": 2,
      "title": "Phương pháp Đổi biến và Nguyên hàm từng phần (Mục 322-326)",
      "category": "phuong_phap",
      "content": "- **Đặt ẩn phụ $u = u(x)$:** Suy ra $du = u'(x)\\,dx$, chuyển $\\int f(u(x))u'(x)\\,dx = \\int f(u)\\,du$.\n- **Nguyên hàm từng phần:** $\\int u\\,dv = uv - \\int v\\,du$. Quy tắc ưu tiên đặt $u$: *\"Nhất log – Nhì đa – Tam lượng – Tứ mũ\"*.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_NT_01_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "∫ x^α dx = x^(α+1)/(α+1) + C (α ≠ -1); ∫ (1/x) dx = ln|x| + C",
        "∫ e^x dx = e^x + C; ∫ a^x dx = a^x / ln(a) + C",
        "∫ cos(x) dx = sin(x) + C; ∫ sin(x) dx = -cos(x) + C",
        "∫ f(ax + b) dx = (1/a)·F(ax + b) + C (với a ≠ 0)"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_NT_01_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_NT_02": [
    {
      "id": "BG_TOAN_NT_02_KP_1",
      "order": 1,
      "title": "Công thức Newton – Leibniz (Mục 332-336)",
      "category": "khai_niem",
      "content": "Nếu $f(x)$ liên tục trên $[a; b]$ và $F(x)$ là một nguyên hàm của $f(x)$ thì:\n$$\\int_a^b f(x)\\,dx = F(b) - F(a)$$\n- Tích phân chỉ phụ thuộc vào cận $a, b$ và dạng hàm $f$, **không phụ thuộc vào tên biến** ($\\int_a^b f(x)dx = \\int_a^b f(t)dt$).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9f/Integral_example.svg/560px-Integral_example.svg.png",
        "caption": "Ý nghĩa hình học của tích phân xác định tính diện tích hình phẳng giới hạn bởi đồ thị",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Integral_example.svg"
      }
    },
    {
      "id": "BG_TOAN_NT_02_KP_2",
      "order": 2,
      "title": "Tính chất đặc biệt và Ứng dụng bài toán thực tế",
      "category": "phuong_phap",
      "content": "- **Đổi cận:** $\\int_a^a f(x)dx = 0$; $\\int_a^b f(x)dx = -\\int_b^a f(x)dx$.\n- **Tích phân đổi biến nhớ ĐỔI CẬN:** Khi đặt $t = u(x)$, cần thay đổi ngay $x=a \\Rightarrow t=u(a)$ và $x=b \\Rightarrow t=u(b)$.\n- **Liên hệ vật lí:** Quãng đường đi được từ $t_1$ đến $t_2$ là $S = \\int_{t_1}^{t_2} v(t)\\,dt$.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_NT_02_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Định lí Newton - Leibniz: ∫_[a;b] f(x) dx = F(b) - F(a)",
        "Cộng khoảng tích phân: ∫_[a;b] f(x)dx = ∫_[a;c] f(x)dx + ∫_[c;b] f(x)dx",
        "Hàm chẵn trên [-a; a]: ∫_[-a;a] f(x)dx = 2·∫_[0;a] f(x)dx; Hàm lẻ trên [-a; a]: tích phân bằng 0"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_NT_02_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 12: Tích phân và tính chất tích phân xác định**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_NT_03": [
    {
      "id": "BG_TOAN_NT_03_KP_1",
      "order": 1,
      "title": "Diện tích hình phẳng (Mục 337-339)",
      "category": "khai_niem",
      "content": "- Giới hạn bởi $y=f(x)$, trục $Ox$ ($y=0$), $x=a, x=b$: $S = \\int_a^b |f(x)|\\,dx$.\n- Giới hạn bởi hai đường $y=f(x)$, $y=g(x)$, $x=a, x=b$: $S = \\int_a^b |f(x) - g(x)|\\,dx$. Khi chưa cho cận, giải phương trình hoành độ giao điểm $f(x)=g(x)$ để tìm cận nhỏ nhất và lớn nhất.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/9/9f/Integral_example.svg/560px-Integral_example.svg.png",
        "caption": "Ý nghĩa hình học của tích phân xác định tính diện tích hình phẳng giới hạn bởi đồ thị",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Integral_example.svg"
      }
    },
    {
      "id": "BG_TOAN_NT_03_KP_2",
      "order": 2,
      "title": "Thể tích khối tròn xoay & Vật thể bất kì",
      "category": "phuong_phap",
      "content": "- **Thiết diện vuông góc trục $Ox$ có diện tích $S(x)$:** $V = \\int_a^b S(x)\\,dx$.\n- **Khối tròn xoay quay quanh $Ox$:** $V = \\pi \\int_a^b [f(x)]^2\\,dx$ (luôn có hệ số $\\pi$ ở phía trước).",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_NT_03_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Diện tích giới hạn bởi y=f(x), y=g(x), x=a, x=b: S = ∫_[a;b] |f(x) - g(x)| dx",
        "Thể tích vật thể có thiết diện diện tích S(x): V = ∫_[a;b] S(x) dx",
        "Thể tích khối tròn xoay quay quanh Ox: V = π·∫_[a;b] [f(x)]² dx",
        "Hình phẳng giữa 2 đồ thị quay quanh Ox (cùng phía): V = π·∫_[a;b] |f²(x) - g²(x)| dx"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_NT_03_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_OXYZ_01": [
    {
      "id": "BG_TOAN_OXYZ_01_KP_1",
      "order": 1,
      "title": "Vectơ pháp tuyến và Phương trình tổng quát (Mục 366-371)",
      "category": "khai_niem",
      "content": "- Vectơ $\\vec{n} = (A; B; C) \\neq \\vec{0}$ có giá vuông góc với $(P)$ gọi là vectơ pháp tuyến. Nếu $(P)$ có cặp vectơ chỉ phương không cùng phương $\\vec{u}, \\vec{v}$ thì $\\vec{n} = [\\vec{u}, \\vec{v}]$.\n- Phương trình tổng quát: $Ax + By + Cz + D = 0$ ($A^2+B^2+C^2 > 0$).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/be/Plane_equation_qtl1.svg/520px-Plane_equation_qtl1.svg.png",
        "caption": "Mặt phẳng (P) và vectơ pháp tuyến trong không gian Oxyz",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Plane_equation_qtl1.svg"
      }
    },
    {
      "id": "BG_TOAN_OXYZ_01_KP_2",
      "order": 2,
      "title": "Vị trí tương đối hai mặt phẳng & Khoảng cách",
      "category": "phuong_phap",
      "content": "Cho $(P): A_1x+B_1y+C_1z+D_1=0$ và $(Q): A_2x+B_2y+C_2z+D_2=0$:\n- Song song $\\Leftrightarrow \\frac{A_1}{A_2}=\\frac{B_1}{B_2}=\\frac{C_1}{C_2} \\neq \\frac{D_1}{D_2}$.\n- Trùng nhau $\\Leftrightarrow$ cả 4 tỉ số bằng nhau.\n- Vuông góc $\\Leftrightarrow A_1A_2 + B_1B_2 + C_1C_2 = 0$.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_OXYZ_01_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Mặt phẳng (P) qua M₀(x₀; y₀; z₀) nhận VTPT n=(A; B; C): A(x-x₀)+B(y-y₀)+C(z-z₀) = 0",
        "Phương trình đoạn chắn qua A(a;0;0), B(0;b;0), C(0;0;c): x/a + y/b + z/c = 1",
        "Khoảng cách điểm M đến (P): d(M, (P)) = |Ax_M + By_M + Cz_M + D| / √(A² + B² + C²)"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_OXYZ_01_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 14: Phương trình mặt phẳng trong không gian Oxyz**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_OXYZ_02": [
    {
      "id": "BG_TOAN_OXYZ_02_KP_1",
      "order": 1,
      "title": "Vectơ chỉ phương (VTCP) và Phương trình đường thẳng (Mục 372-374)",
      "category": "khai_niem",
      "content": "- Vectơ $\\vec{u} \\neq \\vec{0}$ có giá song song hoặc trùng với đường thẳng $\\Delta$ là một VTCP của $\\Delta$.\n- Khi đường thẳng là **giao tuyến** của 2 mặt phẳng $(P), (Q)$ có VTPT $\\vec{n}_P, \\vec{n}_Q$, ta chọn VTCP $\\vec{u} = [\\vec{n}_P, \\vec{n}_Q]$.\n- Đường thẳng đi qua điểm $M_0$ và vuông góc với mặt phẳng $(P)$ nhận VTPT $\\vec{n}_P$ làm VTCP.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/be/Plane_equation_qtl1.svg/520px-Plane_equation_qtl1.svg.png",
        "caption": "Mặt phẳng (P) và vectơ pháp tuyến trong không gian Oxyz",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Plane_equation_qtl1.svg"
      }
    },
    {
      "id": "BG_TOAN_OXYZ_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Tham số đi qua M₀(x₀; y₀; z₀), VTCP u=(a; b; c): x = x₀+at; y = y₀+bt; z = z₀+ct",
        "Chính tắc (a, b, c ≠ 0): (x - x₀)/a = (y - y₀)/b = (z - z₀)/c"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_TOAN_OXYZ_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_TOAN_OXYZ_03": [
    {
      "id": "BG_TOAN_OXYZ_03_KP_1",
      "order": 1,
      "title": "Vị trí tương đối giữa 2 đường thẳng $d_1, d_2$ (Mục 375-385)",
      "category": "khai_niem",
      "content": "- **Song song / Trùng:** $\\vec{u}_1$ cùng phương $\\vec{u}_2$ (xét thêm điểm $M_1 \\in d_1$ có thuộc $d_2$ hay không).\n- **Cắt nhau / Chéo nhau:** Xét tích hỗn tạp $T = [\\vec{u}_1, \\vec{u}_2] \\cdot \\overrightarrow{M_1M_2}$. Nếu $T = 0$ (và $\\vec{u}_1, \\vec{u}_2$ không cùng phương) $\\Rightarrow$ **cắt nhau**; nếu $T \\neq 0 \\Rightarrow$ **chéo nhau**.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/be/Plane_equation_qtl1.svg/520px-Plane_equation_qtl1.svg.png",
        "caption": "Mặt phẳng (P) và vectơ pháp tuyến trong không gian Oxyz",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Plane_equation_qtl1.svg"
      }
    },
    {
      "id": "BG_TOAN_OXYZ_03_KP_2",
      "order": 2,
      "title": "Giao điểm & Hình chiếu (Mục 380-383)",
      "category": "phuong_phap",
      "content": "- Muốn tìm điểm $H$ là hình chiếu vuông góc của $A$ lên đường thẳng $d(t)$: viết tọa độ $H(x(t); y(t); z(t))$, rồi giải $\\overrightarrow{AH} \\cdot \\vec{u}_d = 0$ tìm $t$.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_OXYZ_03_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Hình chiếu H của M lên đường thẳng d(t): Giải MH · u_d = 0 tìm tham số t",
        "Hình chiếu H của M lên (P): Giao điểm đường thẳng qua M theo phương n_P với (P)",
        "Khoảng cách giữa 2 đường chéo nhau: d(d₁, d₂) = |[u₁, u₂] · M₁M₂| / |[u₁, u₂]|"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_OXYZ_03_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_OXYZ_04": [
    {
      "id": "BG_TOAN_OXYZ_04_KP_1",
      "order": 1,
      "title": "Quy tắc nhớ công thức góc Oxyz (Mục 384)",
      "category": "khai_niem",
      "content": "Mọi góc giữa hai đường thẳng, đường và mặt, hai mặt phẳng đều nằm trong đoạn $[0^\\circ; 90^\\circ]$ nên luôn có **dấu giá trị tuyệt đối** ở tử số:\n- **Cùng loại (Đường – Đường hoặc Mặt – Mặt):** dùng **$\\cos$** tích vô hướng của cặp VTCP hoặc cặp VTPT.\n- **Khác loại (Đường thẳng $d$ và Mặt phẳng $P$):** dùng **$\\sin$** tích vô hướng giữa VTCP $\\vec{u}_d$ và VTPT $\\vec{n}_P$. Nếu kết quả $\\sin \\varphi = 0$ thì $d \\parallel (P)$ hoặc $d \\subset (P)$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/be/Plane_equation_qtl1.svg/520px-Plane_equation_qtl1.svg.png",
        "caption": "Mặt phẳng (P) và vectơ pháp tuyến trong không gian Oxyz",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Plane_equation_qtl1.svg"
      }
    },
    {
      "id": "BG_TOAN_OXYZ_04_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Góc giữa 2 đường thẳng d₁, d₂: cos(d₁, d₂) = |u₁ · u₂| / (|u₁|·|u₂|)",
        "Góc giữa đường thẳng d và mặt phẳng (P): sin(d, (P)) = |u_d · n_P| / (|u_d|·|n_P|)",
        "Góc giữa 2 mặt phẳng (P), (Q): cos((P), (Q)) = |n_P · n_Q| / (|n_P|·|n_Q|)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_TOAN_OXYZ_04_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 16: Công thức tính góc trong không gian Oxyz**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_TOAN_OXYZ_05": [
    {
      "id": "BG_TOAN_OXYZ_05_KP_1",
      "order": 1,
      "title": "Hai dạng phương trình mặt cầu (Mục 364-365, 377-378)",
      "category": "khai_niem",
      "content": "- Tâm $I(a; b; c)$, bán kính $R$: $(x - a)^2 + (y - b)^2 + (z - c)^2 = R^2$.\n- Khai triển $x^2+y^2+z^2 - 2ax - 2by - 2cz + d = 0$ với điều kiện $a^2+b^2+c^2-d > 0$ và $R = \\sqrt{a^2+b^2+c^2-d}$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/be/Plane_equation_qtl1.svg/520px-Plane_equation_qtl1.svg.png",
        "caption": "Mặt phẳng (P) và vectơ pháp tuyến trong không gian Oxyz",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Plane_equation_qtl1.svg"
      }
    },
    {
      "id": "BG_TOAN_OXYZ_05_KP_2",
      "order": 2,
      "title": "Vị trí tương đối mặt cầu $(S)$ và mặt phẳng $(P)$",
      "category": "phuong_phap",
      "content": "Đặt $h = d(I, (P))$:\n- Nếu $h > R$: $(P)$ không cắt $(S)$.\n- Nếu $h = R$: $(P)$ **tiếp xúc** với $(S)$.\n- Nếu $h < R$: $(P)$ cắt $(S)$ theo giao tuyến là đường tròn tâm $H$ (hình chiếu $I$ lên $(P)$) và bán kính $r = \\sqrt{R^2 - h^2}$.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_OXYZ_05_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Dạng chuẩn tâm I(a; b; c), bán kính R: (x-a)² + (y-b)² + (z-c)² = R²",
        "Dạng khai triển: x² + y² + z² - 2ax - 2by - 2cz + d = 0 (điều kiện a² + b² + c² - d > 0)",
        "Tâm I(a; b; c), bán kính R = √(a² + b² + c² - d)",
        "Mặt phẳng (P) cắt mặt cầu (S) theo đường tròn bán kính r: R² = r² + [d(I, (P))]²"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_OXYZ_05_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 17: Phương trình mặt cầu trong không gian Oxyz**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_XS_01": [
    {
      "id": "BG_TOAN_XS_01_KP_1",
      "order": 1,
      "title": "Định nghĩa Xác suất có điều kiện (Mục 388, 391)",
      "category": "khai_niem",
      "content": "Xác suất để biến cố $A$ xảy ra **khi biết biến cố $B$ đã xảy ra** ($P(B)>0$) là:\n$$P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)}$$\n- Trường hợp không gian mẫu đồng khả năng: $P(A \\mid B) = \\frac{n(A \\cap B)}{n(B)}$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/18/Bayes%27_Theorem_MMB_01.jpg/560px-Bayes%27_Theorem_MMB_01.jpg",
        "caption": "Minh họa công thức xác suất có điều kiện và công thức Bayes",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Bayes%27_Theorem_MMB_01.jpg"
      }
    },
    {
      "id": "BG_TOAN_XS_01_KP_2",
      "order": 2,
      "title": "Sơ đồ hình cây & Biến cố độc lập",
      "category": "phuong_phap",
      "content": "- Dùng **sơ đồ hình cây** tách 2 giai đoạn giúp xác định ngay nhánh $P(B)$ và xác suất nhánh $P(A \\mid B)$, sau đó lấy tích dọc theo nhánh để ra $P(A \\cap B)$.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_XS_01_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "P(A|B) = P(A ∩ B) / P(B) = n(A ∩ B) / n(B) (với P(B) > 0)",
        "Quy tắc nhân xác suất: P(A ∩ B) = P(B)·P(A|B) = P(A)·P(B|A)",
        "Biến cố đối có điều kiện: P(A̅|B) = 1 - P(A|B)",
        "Nếu A, B độc lập: P(A|B) = P(A|B̅) = P(A)"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_XS_01_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_XS_02": [
    {
      "id": "BG_TOAN_XS_02_KP_1",
      "order": 1,
      "title": "Công thức xác suất toàn phần (Mục 389, 393)",
      "category": "khai_niem",
      "content": "Với hai biến cố $A, B$ thỏa mãn $0 < P(B) < 1$:\n$$P(A) = P(B)\\cdot P(A \\mid B) + P(\\overline{B})\\cdot P(A \\mid \\overline{B})$$\n- **Ý nghĩa:** Khi biến cố $A$ xuất hiện thông qua nhiều kịch bản loại trừ lẫn nhau ($B$ hoặc $\\overline{B}$), xác suất toàn phần là tổng xác suất $A$ xảy ra theo từng nhánh trên sơ đồ cây.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/18/Bayes%27_Theorem_MMB_01.jpg/560px-Bayes%27_Theorem_MMB_01.jpg",
        "caption": "Minh họa công thức xác suất có điều kiện và công thức Bayes",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Bayes%27_Theorem_MMB_01.jpg"
      }
    },
    {
      "id": "BG_TOAN_XS_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Công thức xác suất toàn phần: P(A) = P(B)·P(A|B) + P(B̅)·P(A|B̅)",
        "Mở rộng hệ đầy đủ (B₁, B₂,..., B_k): P(A) = ∑ P(B_i)·P(A|B_i)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_TOAN_XS_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 19 (Phần 1): Công thức xác suất toàn phần**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_TOAN_XS_03": [
    {
      "id": "BG_TOAN_XS_03_KP_1",
      "order": 1,
      "title": "Công thức Bayes (Mục 390)",
      "category": "khai_niem",
      "content": "Giả sử $P(A) > 0$ và $0 < P(B) < 1$:\n$$P(B \\mid A) = \\frac{P(B)\\cdot P(A \\mid B)}{P(A)} = \\frac{P(B)\\cdot P(A \\mid B)}{P(B)\\cdot P(A \\mid B) + P(\\overline{B})\\cdot P(A \\mid \\overline{B})}$$",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/18/Bayes%27_Theorem_MMB_01.jpg/560px-Bayes%27_Theorem_MMB_01.jpg",
        "caption": "Minh họa công thức xác suất có điều kiện và công thức Bayes",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Bayes%27_Theorem_MMB_01.jpg"
      }
    },
    {
      "id": "BG_TOAN_XS_03_KP_2",
      "order": 2,
      "title": "Nhận diện nhanh đề thi THPT 2025–2026",
      "category": "phuong_phap",
      "content": "- Thường xuất hiện trong bài toán y khoa (dương tính thật/dương tính giả), kiểm định chất lượng sản phẩm từ nhiều phân xưởng, hoặc chọn hộp bi.\n- **Mẹo làm nhanh:** Tử số là xác suất *nhánh cần hỏi*, mẫu số là *tổng xác suất toàn phần $P(A)$* của kết quả đã quan sát.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_XS_03_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Công thức Bayes: P(B|A) = [P(B)·P(A|B)] / P(A)",
        "Khai triển Bayes: P(B|A) = [P(B)·P(A|B)] / [P(B)·P(A|B) + P(B̅)·P(A|B̅)]"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_XS_03_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_TOAN_MULOG_01": [
    {
      "id": "BG_TOAN_MULOG_01_KP_1",
      "order": 1,
      "title": "Quy tắc Lũy thừa & Lôgarit trọng tâm (Mục 188-210)",
      "category": "khai_niem",
      "content": "Với $0 < a \\neq 1$ và $b, c > 0$:\n- $a^{\\log_a b} = b$; $\\log_a(bc) = \\log_a b + \\log_a c$; $\\log_a\\frac{b}{c} = \\log_a b - \\log_a c$.\n- **Đổi cơ số:** $\\log_a b = \\frac{\\log_c b}{\\log_c a}$; $\\log_a b \\cdot \\log_b c = \\log_a c$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c6/Exp.svg/520px-Exp.svg.png",
        "caption": "Đồ thị hàm số mũ và hàm số lôgarit đối xứng qua đường phân giác y = x",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Exp.svg"
      }
    },
    {
      "id": "BG_TOAN_MULOG_01_KP_2",
      "order": 2,
      "title": "Phương trình & Bất phương trình Mũ – Lôgarit",
      "category": "phuong_phap",
      "content": "- Luôn kiểm tra **điều kiện xác định biểu thức dưới dấu log** ($u(x) > 0$) TRƯỚC KHI biến đổi!\n- Khi giải bất phương trình $a^{f(x)} > a^{g(x)}$ hoặc $\\log_a f(x) > \\log_a g(x)$:\n  - Cơ số $a > 1$: Hàm đồng biến $\\Rightarrow$ **giữ nguyên chiều** bất phương trình.\n  - Cơ số $0 < a < 1$: Hàm nghịch biến $\\Rightarrow$ **đảo chiều** bất phương trình.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_TOAN_MULOG_01_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "a^(log_a b) = b; log_a(b·c) = log_a b + log_a c; log_(a^α) b^β = (β/α)·log_a b",
        "(a^x)' = a^x·ln(a); (e^x)' = e^x; (log_a x)' = 1/(x·ln(a)); (ln x)' = 1/x",
        "Phương trình a^f(x) = b (a>0, a≠1, b>0) ⟺ f(x) = log_a b",
        "Bất phương trình a^f(x) > a^g(x): giữ chiều nếu a > 1; ĐẢO CHIỀU nếu 0 < a < 1"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_TOAN_MULOG_01_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_LI_NH_01": [
    {
      "id": "BG_LI_NH_01_KP_1",
      "order": 1,
      "title": "Nội dung mô hình động học phân tử về cấu tạo chất (MAP Study - Bài 1)",
      "category": "khai_niem",
      "content": "- Các chất được cấu tạo từ các hạt riêng biệt gọi là **phân tử** (bao gồm nguyên tử, phân tử, ion).\n- Các phân tử chuyển động hỗn loạn không ngừng (chuyển động nhiệt). Nhiệt độ càng cao thì tốc độ chuyển động nhiệt càng lớn.\n- Giữa các phân tử đồng thời tồn tại cả **lực hút** và **lực đẩy**:\n  - Khoảng cách rất nhỏ: Lực đẩy trội hơn lực hút.\n  - Khoảng cách lớn hơn kích thước phân tử: Lực hút trội hơn lực đẩy.\n  - Khoảng cách rất lớn: Lực liên kết không đáng kể.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Phase_change_-_en.svg/560px-Phase_change_-_en.svg.png",
        "caption": "Sơ đồ các quá trình chuyển thể giữa rắn, lỏng và khí",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Phase_change_-_en.svg"
      }
    },
    {
      "id": "BG_LI_NH_01_KP_2",
      "order": 2,
      "title": "So sánh 3 thể Rắn – Lỏng – Khí",
      "category": "phuong_phap",
      "content": "- **Thể rắn:** Có hình dạng và thể tích xác định.\n- **Thể lỏng:** Có thể tích xác định, hình dạng phụ thuộc bình chứa.\n- **Thể khí:** Chiếm toàn bộ thể tích bình chứa, dễ nén.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_LI_NH_01_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Chất rắn: Phân tử sát nhau, lực liên kết mạnh, dao động quanh vị trí cân bằng cố định",
        "Chất lỏng: Khoảng cách phân tử vừa, lực liên kết trung bình, có thể tích riêng nhưng không có hình dạng riêng",
        "Chất khí: Khoảng cách phân tử rất lớn, lực liên kết rất yếu, chuyển động hỗn loạn không ngừng"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_LI_NH_01_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 1: Cấu trúc của chất & Mô hình động học phân tử**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_LI_NH_02": [
    {
      "id": "BG_LI_NH_02_KP_1",
      "order": 1,
      "title": "Quá trình chuyển thể (MAP Study - Bài 2)",
      "category": "khai_niem",
      "content": "- **Sự nóng chảy & Đông đặc:** Chất rắn kết tinh (nước đá, sắt, đồng...) nóng chảy ở một **nhiệt độ xác định** (tại $0^\\circ\\text{C}$ đối với nước đá tinh khiết), nhiệt độ không tăng trong suốt thời gian đang nóng chảy. Chất rắn vô định hình (nhựa đường, thủy tinh) không có nhiệt độ nóng chảy cố định.\n- **Sự hóa hơi (Bay hơi & Sôi):**\n  - **Bay hơi:** Xảy ra trên mặt thoáng ở **nhiệt độ bất kì**; tốc độ bay hơi tăng khi diện tích mặt thoáng lớn, nhiệt độ cao, có gió và độ ẩm không khí thấp.\n  - **Sôi:** Xảy ra ở **nhiệt độ sôi** cố định (phụ thuộc bản chất chất lỏng và áp suất trên mặt thoáng; ở $1\\text{ atm}$ nước sôi tại $100^\\circ\\text{C}$).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Phase_change_-_en.svg/560px-Phase_change_-_en.svg.png",
        "caption": "Sơ đồ các quá trình chuyển thể giữa rắn, lỏng và khí",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Phase_change_-_en.svg"
      }
    },
    {
      "id": "BG_LI_NH_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Nóng chảy: Rắn → Lỏng (chất kết tinh giữ nhiệt độ nóng chảy không đổi ở áp suất chuẩn)",
        "Bay hơi: xảy ra trên bề mặt thoáng ở mọi nhiệt độ",
        "Sôi: xảy ra đồng thời trong lòng chất lỏng và trên bề mặt ở nhiệt độ sôi xác định"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_NH_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 2: Sự liên kết phân tử và Sự chuyển thể của các chất**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_NH_03": [
    {
      "id": "BG_LI_NH_03_KP_1",
      "order": 1,
      "title": "Khái niệm Nội năng ($U$) (MAP Study - Bài 3)",
      "category": "khai_niem",
      "content": "- Nội năng của vật là tổng **động năng** và **thế năng** của các phân tử cấu tạo nên vật. Đơn vị là **Jun ($\\text{J}$)**.\n- Nội năng phụ thuộc vào **nhiệt độ $T$** và **thể tích $V$** ($U = f(T, V)$). Riêng **khí lí tưởng** chỉ phụ thuộc nhiệt độ $T$.\n- Hai cách làm biến đổi nội năng: **Thực hiện công** và **Truyền nhiệt**.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Phase_change_-_en.svg/560px-Phase_change_-_en.svg.png",
        "caption": "Sơ đồ các quá trình chuyển thể giữa rắn, lỏng và khí",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Phase_change_-_en.svg"
      }
    },
    {
      "id": "BG_LI_NH_03_KP_2",
      "order": 2,
      "title": "Định luật I của Nhiệt động lực học",
      "category": "phuong_phap",
      "content": "$$\\Delta U = A + Q$$\n- $Q > 0$: Hệ nhận nhiệt lượng; $Q < 0$: Hệ truyền (tỏa) nhiệt lượng.\n- $A > 0$: Hệ nhận công (ví dụ bị nén); $A < 0$: Hệ thực hiện công (ví dụ giãn nở sinh công).",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_LI_NH_03_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Nội năng U = f(T, V): Tổng động năng chuyển động nhiệt và thế năng tương tác các phân tử",
        "Định luật I Nhiệt động lực học: ΔU = A + Q",
        "Quy ước dấu: Q > 0 vật nhận nhiệt, Q < 0 vật tỏa nhiệt; A > 0 vật nhận công, A < 0 vật thực hiện công",
        "Hiệu suất động cơ nhiệt: H = |A|/Q₁ = (Q₁ - Q₂)/Q₁"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_LI_NH_03_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 3: Nội năng & Định luật I của Nhiệt động lực học**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_LI_NH_04": [
    {
      "id": "BG_LI_NH_04_KP_1",
      "order": 1,
      "title": "Các thang đo nhiệt độ (MAP Study - Bài 4)",
      "category": "khai_niem",
      "content": "- **Thang nhiệt độ Celsius ($^\\circ\\text{C}$):** Chọn mốc $0^\\circ\\text{C}$ là nhiệt độ nước đá đang tan và $100^\\circ\\text{C}$ là nhiệt độ hơi nước đang sôi ở áp suất $1\\text{ atm}$.\n- **Thang nhiệt độ tuyệt đối Kelvin ($\\text{K}$):** Đơn vị chuẩn SI; mốc $0\\text{ K} = -273{,}15^\\circ\\text{C}$ (không độ tuyệt đối). Công thức đổi gần đúng: $T(\\text{K}) = t(^\\circ\\text{C}) + 273$.\n- **Thang Fahrenheit ($^\\circ\\text{F}$):** $t(^\\circ\\text{F}) = 1{,}8\\,t(^\\circ\\text{C}) + 32$ ($0^\\circ\\text{C} = 32^\\circ\\text{F}$, $100^\\circ\\text{C} = 212^\\circ\\text{F}$).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Phase_change_-_en.svg/560px-Phase_change_-_en.svg.png",
        "caption": "Sơ đồ các quá trình chuyển thể giữa rắn, lỏng và khí",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Phase_change_-_en.svg"
      }
    },
    {
      "id": "BG_LI_NH_04_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Đổi sang độ Kelvin (SI): T(K) = t(°C) + 273",
        "Độ biến thiên nhiệt độ: ΔT(K) = Δt(°C)",
        "Đổi sang độ Fahrenheit: t(°F) = 1,8·t(°C) + 32"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_NH_04_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 4: Nhiệt độ, Nhiệt kế & Thang nhiệt độ (Celsius, Kelvin, Fahrenheit)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_NH_05": [
    {
      "id": "BG_LI_NH_05_KP_1",
      "order": 1,
      "title": "Nhiệt dung riêng ($c$) (MAP Study - Bài 5)",
      "category": "khai_niem",
      "content": "- Nhiệt dung riêng của một chất là nhiệt lượng cần truyền cho $1\\text{ kg}$ chất đó để làm cho nhiệt độ của nó tăng thêm $1^\\circ\\text{C}$ ($1\\text{ K}$). Đơn vị: $\\text{J/(kg}\\cdot\\text{K)}$.\n- Công thức tính nhiệt lượng: $Q = m\\cdot c\\cdot \\Delta t$.\n- Tham khảo bảng giá trị đặc trưng (trang 17 tài liệu MAP Study): Nước $4180$, Nước biển $3950$, Rượu $2500$, Nhôm $880$, Đồng $380$, Chì $126\\text{ J/(kg}\\cdot\\text{K)}$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Phase_change_-_en.svg/560px-Phase_change_-_en.svg.png",
        "caption": "Sơ đồ các quá trình chuyển thể giữa rắn, lỏng và khí",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Phase_change_-_en.svg"
      }
    },
    {
      "id": "BG_LI_NH_05_KP_2",
      "order": 2,
      "title": "Điều kiện cân bằng nhiệt",
      "category": "phuong_phap",
      "content": "Khi có nhiều vật trao đổi nhiệt trong hệ cô lập: $\\sum Q_i = 0$ hay $\\sum Q_{\\text{thu}} = \\sum Q_{\\text{tỏa}}$.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_LI_NH_05_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Nhiệt lượng thu/tỏa khi thay đổi nhiệt độ: Q = m·c·Δt = m·c·(t₂ - t₁)",
        "Phương trình cân bằng nhiệt: Q₁ + Q₂ + ... + Q_n = 0 (hay Q_tỏa = Q_thu)",
        "Nhiệt dung riêng của nước ≈ 4180 J/(kg.K), Đồng ≈ 380 J/(kg.K), Nhôm ≈ 880 J/(kg.K)"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_LI_NH_05_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 5: Nhiệt dung riêng & Phương trình cân bằng nhiệt**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_LI_NH_06": [
    {
      "id": "BG_LI_NH_06_KP_1",
      "order": 1,
      "title": "Nhiệt nóng chảy riêng ($\\lambda$) (MAP Study - Bài 6)",
      "category": "khai_niem",
      "content": "- Là nhiệt lượng cần cung cấp để $1\\text{ kg}$ chất rắn chuyển hoàn toàn sang thể lỏng ở **nhiệt độ nóng chảy không đổi**: $Q = \\lambda \\cdot m$.\n- Theo bảng MAP Study trang 21: Nước đá ($0^\\circ\\text{C}$): $334\\text{ J/g}$; Sắt ($1538^\\circ\\text{C}$): $277\\text{ J/g}$; Đồng ($1084^\\circ\\text{C}$): $180\\text{ J/g}$; Chì ($327^\\circ\\text{C}$): $25\\text{ J/g}$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Phase_change_-_en.svg/560px-Phase_change_-_en.svg.png",
        "caption": "Sơ đồ các quá trình chuyển thể giữa rắn, lỏng và khí",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Phase_change_-_en.svg"
      }
    },
    {
      "id": "BG_LI_NH_06_KP_2",
      "order": 2,
      "title": "Nhiệt hóa hơi riêng ($L$)",
      "category": "phuong_phap",
      "content": "- Là nhiệt lượng cần truyền để $1\\text{ kg}$ chất lỏng chuyển hoàn toàn sang thể khí ở **nhiệt độ sôi không đổi**: $Q = L \\cdot m$.\n- Theo bảng MAP Study trang 21: Nước ($100^\\circ\\text{C}$): $2260\\text{ J/g}$; Rượu ($78^\\circ\\text{C}$): $857\\text{ J/g}$.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_LI_NH_06_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Nhiệt nóng chảy riêng λ (J/kg): Q = λ·m (Nước đá λ ≈ 334 J/g = 3,34·10⁵ J/kg)",
        "Nhiệt hóa hơi riêng L (J/kg): Q = L·m (Nước L ≈ 2260 J/g = 2,26·10⁶ J/kg)"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_LI_NH_06_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 6: Nhiệt nóng chảy riêng & Nhiệt hóa hơi riêng**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_LI_KHI_01": [
    {
      "id": "BG_LI_KHI_01_KP_1",
      "order": 1,
      "title": "Đặc điểm chuyển động của phân tử khí (MAP Study - Ch2 Bài 1)",
      "category": "khai_niem",
      "content": "- Chuyển động Brown quan sát được dưới kính hiển vi là bằng chứng trực tiếp cho chuyển động nhiệt hỗn loạn không ngừng của phân tử chất lỏng và chất khí.\n- **Mô hình khí lí tưởng:** Coi các phân tử là các chất điểm có kích thước không đáng kể so với khoảng cách giữa chúng và chỉ tương tác với nhau hoặc với thành bình khi va chạm hoàn toàn đàn hồi.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Translational_motion.gif/420px-Translational_motion.gif",
        "caption": "Mô hình chuyển động nhiệt hỗn loạn của các phân tử khí lí tưởng",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Translational_motion.gif"
      }
    },
    {
      "id": "BG_LI_KHI_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Số mol n = m/M = N/N_A (hằng số Avogadro N_A = 6,02·10²³ mol⁻¹)",
        "Khí lí tưởng: Phân tử coi là chất điểm, chỉ tương tác khi va chạm đàn hồi"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_KHI_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 1: Mô hình động học phân tử chất khí**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_KHI_02": [
    {
      "id": "BG_LI_KHI_02_KP_1",
      "order": 1,
      "title": "Định luật Boyle (Quá trình đẳng nhiệt) (MAP Study - Ch2 Bài 2)",
      "category": "khai_niem",
      "content": "- Trong quá trình biến đổi trạng thái mà nhiệt độ giữ không đổi (**đẳng nhiệt**) của một lượng khí xác định, áp suất tỉ lệ nghịch với thể tích:\n$$p \\cdot V = \\text{hằng số} \\Leftrightarrow p_1 V_1 = p_2 V_2$$\n- **Đồ thị đẳng nhiệt:** Đường **hyperbol** trong hệ tọa độ $(p, V)$, và là đường thẳng vuông góc trục $T$ trong hệ $(p, T)$ hoặc $(V, T)$. Đẳng nhiệt ứng với nhiệt độ $T_2 > T_1$ nằm xa gốc tọa độ hơn trong hệ $(p, V)$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Translational_motion.gif/420px-Translational_motion.gif",
        "caption": "Mô hình chuyển động nhiệt hỗn loạn của các phân tử khí lí tưởng",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Translational_motion.gif"
      }
    },
    {
      "id": "BG_LI_KHI_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Thông số trạng thái: Áp suất p (Pa), Thể tích V (m³), Nhiệt độ tuyệt đối T (K)",
        "Định luật Boyle (T = const): p·V = hằng số ⟺ p₁·V₁ = p₂·V₂",
        "Đổi đơn vị: 1 atm = 1,013·10⁵ Pa; 1 mmHg = 133,3 Pa; 1 lít = 1 dm³ = 10⁻³ m³"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_KHI_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 2: Thông số trạng thái & Định luật Boyle (Đẳng nhiệt)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_KHI_03": [
    {
      "id": "BG_LI_KHI_03_KP_1",
      "order": 1,
      "title": "Định luật Charles (MAP Study - Ch2 Bài 3)",
      "category": "khai_niem",
      "content": "- Trong quá trình **đẳng áp** (áp suất $p$ giữ không đổi) của một khối lượng khí xác định, thể tích tỉ lệ thuận với nhiệt độ tuyệt đối $T(\\text{K})$:\n$$\\frac{V}{T} = \\text{hằng số} \\Leftrightarrow \\frac{V_1}{T_1} = \\frac{V_2}{T_2}$$\n- **Chú ý đồ thị $(V, T)$:** Đường đẳng áp có đường kéo dài đi qua gốc tọa độ $O$. Đường đẳng áp ở áp suất thấp hơn có độ dốc lớn hơn.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Translational_motion.gif/420px-Translational_motion.gif",
        "caption": "Mô hình chuyển động nhiệt hỗn loạn của các phân tử khí lí tưởng",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Translational_motion.gif"
      }
    },
    {
      "id": "BG_LI_KHI_03_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Định luật Charles (p = const): V/T = hằng số ⟺ V₁/T₁ = V₂/T₂",
        "Đường đẳng áp trong hệ (V, T): Đường thẳng kéo dài đi qua gốc tọa độ O"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_KHI_03_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 3: Định luật Charles (Quá trình đẳng áp)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_KHI_04": [
    {
      "id": "BG_LI_KHI_04_KP_1",
      "order": 1,
      "title": "Định luật cho quá trình đẳng tích (MAP Study - Ch2 Bài 4)",
      "category": "khai_niem",
      "content": "- Khi thể tích $V$ của một lượng khí xác định giữ không đổi (bình kín cứng), áp suất $p$ tỉ lệ thuận với nhiệt độ tuyệt đối $T$:\n$$\\frac{p}{T} = \\text{hằng số} \\Leftrightarrow \\frac{p_1}{T_1} = \\frac{p_2}{T_2}$$",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Translational_motion.gif/420px-Translational_motion.gif",
        "caption": "Mô hình chuyển động nhiệt hỗn loạn của các phân tử khí lí tưởng",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Translational_motion.gif"
      }
    },
    {
      "id": "BG_LI_KHI_04_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Đẳng tích (V = const): p/T = hằng số ⟺ p₁/T₁ = p₂/T₂",
        "Bình kín có thể tích không đổi ⟹ V₁ = V₂"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_KHI_04_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 4: Quá trình đẳng tích**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_KHI_05": [
    {
      "id": "BG_LI_KHI_05_KP_1",
      "order": 1,
      "title": "Phương trình trạng thái khí lí tưởng (MAP Study - Ch2 Bài 5)",
      "category": "khai_niem",
      "content": "Khi cả ba thông số $p, V, T$ của một lượng khí xác định đều thay đổi từ trạng thái $(p_1, V_1, T_1)$ sang $(p_2, V_2, T_2)$:\n$$\\frac{p_1 V_1}{T_1} = \\frac{p_2 V_2}{T_2}$$",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Translational_motion.gif/420px-Translational_motion.gif",
        "caption": "Mô hình chuyển động nhiệt hỗn loạn của các phân tử khí lí tưởng",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Translational_motion.gif"
      }
    },
    {
      "id": "BG_LI_KHI_05_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Phương trình trạng thái khí lí tưởng (cùng lượng khí): (p₁·V₁)/T₁ = (p₂·V₂)/T₂"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_KHI_05_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 5: Phương trình trạng thái của khí lí tưởng**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_KHI_06": [
    {
      "id": "BG_LI_KHI_06_KP_1",
      "order": 1,
      "title": "Phương trình Clapeyron (MAP Study - Ch2 Bài 5-6)",
      "category": "khai_niem",
      "content": "- Với $n = \\frac{m}{M}$ mol khí ở áp suất $p(\\text{Pa})$, thể tích $V(\\text{m}^3)$, nhiệt độ $T(\\text{K})$:\n$$pV = nRT = \\frac{m}{M}RT$$\ntrong đó hằng số khí lí tưởng $R \\approx 8{,}31\\text{ J/(mol}\\cdot\\text{K)}$.\n- Khi có sự thay đổi lượng khí (bơm thêm khí hoặc xì bớt khí ra ngoài), phải sử dụng **Phương trình Clapeyron** chứ không dùng $pV/T = \\text{const}$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Translational_motion.gif/420px-Translational_motion.gif",
        "caption": "Mô hình chuyển động nhiệt hỗn loạn của các phân tử khí lí tưởng",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Translational_motion.gif"
      }
    },
    {
      "id": "BG_LI_KHI_06_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Phương trình Clapeyron: p·V = n·R·T = (m/M)·R·T",
        "Hằng số khí lí tưởng: R = 8,31 J/(mol·K); hoặc R = 0,082 atm·lít/(mol·K)",
        "Khối lượng riêng chất khí: ρ = m/V = (p·M)/(R·T)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_KHI_06_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 6: Phương trình Clapeyron (pV = nRT)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_KHI_07": [
    {
      "id": "BG_LI_KHI_07_KP_1",
      "order": 1,
      "title": "Công thức cơ bản thuyết động học phân tử (MAP Study - Ch2 Bài 6)",
      "category": "khai_niem",
      "content": "- Áp suất do $N$ phân tử khí tác dụng lên thành bình có thể tích $V$:\n$$p = \\frac{1}{3}\\mu m \\overline{v^2} = \\frac{2}{3}\\mu E_{\\text{đ}}$$\nvới mật độ phân tử $\\mu = \\frac{N}{V}$ và $p = \\mu k T$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Translational_motion.gif/420px-Translational_motion.gif",
        "caption": "Mô hình chuyển động nhiệt hỗn loạn của các phân tử khí lí tưởng",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Translational_motion.gif"
      }
    },
    {
      "id": "BG_LI_KHI_07_KP_2",
      "order": 2,
      "title": "Mối liên hệ giữa Động năng trung bình và Nhiệt độ",
      "category": "phuong_phap",
      "content": "- Hằng số Boltzmann: $k = \\frac{R}{N_A} = 1{,}38 \\times 10^{-23}\\text{ J/K}$.\n- Động năng tịnh tiến trung bình của phân tử chỉ phụ thuộc vào **nhiệt độ tuyệt đối $T$**:\n$$E_{\\text{đ}} = \\frac{3}{2} k T$$",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_LI_KHI_07_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Áp suất chất khí: p = (1/3)·μ·m·v² = (2/3)·μ·E_đ (với μ = N/V là mật độ phân tử)",
        "Hằng số Boltzmann: k = R/N_A = 1,38·10⁻²³ J/K",
        "Động năng tịnh tiến trung bình phân tử: E_đ = (3/2)·k·T",
        "Căn bậc hai trung bình bình phương tốc độ (căn quân phương): v_rms = √(3kT/m) = √(3RT/M)"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_LI_KHI_07_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 7: Áp suất khí theo mô hình động học & Động năng phân tử**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_LI_TT_01": [
    {
      "id": "BG_LI_TT_01_KP_1",
      "order": 1,
      "title": "Từ trường và Đường sức từ (MAP Study - Ch3 Bài 1)",
      "category": "khai_niem",
      "content": "- Từ trường có tính chất cơ bản là gây ra **lực từ** tác dụng lên nam châm hoặc dòng điện đặt trong nó.\n- **Đường sức từ:** Là những đường cong khép kín (ra ở cực Bắc $N$, vào cực Nam $S$ bên ngoài nam châm); tiếp tuyến tại mỗi điểm trùng với phương vectơ cảm ứng từ $\\vec{B}$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/VFPt_cylindrical_magnet_thumb.svg/520px-VFPt_cylindrical_magnet_thumb.svg.png",
        "caption": "Đường sức từ trường xung quanh nam châm và khung dây dẫn",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:VFPt_cylindrical_magnet_thumb.svg"
      }
    },
    {
      "id": "BG_LI_TT_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Từ trường tồn tại xung quanh dòng điện hoặc nam châm, tác dụng lực từ lên dòng điện/nam châm khác",
        "Quy tắc nắm tay phải: Chiều đường sức từ theo các ngón tay hoặc chiều dòng điện"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_TT_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 1: Đại cương về Từ trường & Đường sức từ**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_TT_02": [
    {
      "id": "BG_LI_TT_02_KP_1",
      "order": 1,
      "title": "Cảm ứng từ của các dòng điện quen thuộc (MAP Study - Ch3 Bài 2)",
      "category": "khai_niem",
      "content": "- Dùng **quy tắc nắm tay phải** xác định chiều $\\vec{B}$.\n- **Tương tác giữa 2 dây dẫn thẳng dài song song:** Hai dòng điện **cùng chiều thì hút nhau**, **ngược chiều thì đẩy nhau**, với độ lớn lực trên mỗi mét chiều dài $F/l = 2\\cdot 10^{-7}\\frac{I_1 I_2}{r}$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/VFPt_cylindrical_magnet_thumb.svg/520px-VFPt_cylindrical_magnet_thumb.svg.png",
        "caption": "Đường sức từ trường xung quanh nam châm và khung dây dẫn",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:VFPt_cylindrical_magnet_thumb.svg"
      }
    },
    {
      "id": "BG_LI_TT_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Dòng điện thẳng dài vô hạn: B = 2·10⁻⁷·I / r",
        "Tâm khung dây tròn N vòng bán kính R: B = 2π·10⁻⁷·N·I / R",
        "Trong lòng ống dây dài N vòng dài l: B = 4π·10⁻⁷·n·I (n = N/l)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_TT_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 2: Cảm ứng từ của dây dẫn mang dòng điện đặc biệt**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_TT_03": [
    {
      "id": "BG_LI_TT_03_KP_1",
      "order": 1,
      "title": "Lực từ tác dụng lên dòng điện (MAP Study - Ch3 Bài 3)",
      "category": "khai_niem",
      "content": "- Điểm đặt tại trung điểm đoạn dây; phương vuông góc với mặt phẳng chứa dây dẫn và $\\vec{B}$; chiều theo **quy tắc bàn tay trái**; độ lớn:\n$$F = B\\cdot I\\cdot L\\cdot \\sin\\alpha$$\nvới $\\alpha = (\\vec{B}, \\vec{I})$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/VFPt_cylindrical_magnet_thumb.svg/520px-VFPt_cylindrical_magnet_thumb.svg.png",
        "caption": "Đường sức từ trường xung quanh nam châm và khung dây dẫn",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:VFPt_cylindrical_magnet_thumb.svg"
      }
    },
    {
      "id": "BG_LI_TT_03_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Độ lớn lực từ (Định luật Amperè): F = B·I·L·sin(α)",
        "Quy tắc bàn tay trái: B đâm vào lòng bàn tay, chiều cổ tay→ngón tay là I, ngón cái choãi 90° chỉ chiều lực từ F",
        "Đơn vị Tesla: B = F / (I·L·sinα)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_TT_03_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 3: Lực từ tác dụng lên đoạn dây dẫn thẳng mang dòng điện**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_TT_04": [
    {
      "id": "BG_LI_TT_04_KP_1",
      "order": 1,
      "title": "Định nghĩa Từ thông (MAP Study - Ch3 Bài 6)",
      "category": "khai_niem",
      "content": "Xét khung dây phẳng có $N$ vòng, diện tích mỗi vòng là $S$, vectơ pháp tuyến $\\vec{n}$ hợp với $\\vec{B}$ góc $\\alpha$:\n$$\\Phi = N B S \\cos\\alpha$$\n- Lưu ý góc $\\alpha$ là góc giữa **pháp tuyến $\\vec{n}$** và $\\vec{B}$ (nếu đề cho mặt phẳng khung hợp với $\\vec{B}$ góc $\\beta$ thì $\\alpha = 90^\\circ - \\beta$).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/VFPt_cylindrical_magnet_thumb.svg/520px-VFPt_cylindrical_magnet_thumb.svg.png",
        "caption": "Đường sức từ trường xung quanh nam châm và khung dây dẫn",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:VFPt_cylindrical_magnet_thumb.svg"
      }
    },
    {
      "id": "BG_LI_TT_04_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Từ thông qua 1 vòng dây: Φ = B·S·cos(α) (đơn vị Weber: Wb)",
        "Từ thông qua khung N vòng dây: Φ = N·B·S·cos(α), với α = (n, B)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_TT_04_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 4: Từ thông qua khung dây dẫn**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_TT_05": [
    {
      "id": "BG_LI_TT_05_KP_1",
      "order": 1,
      "title": "Hiện tượng Cảm ứng điện từ (MAP Study - Ch3 Bài 7-8)",
      "category": "khai_niem",
      "content": "- Mỗi khi từ thông qua mạch kín $(C)$ biến thiên thì trong mạch xuất hiện dòng điện cảm ứng.\n- **Định luật Lenz:** Nếu $\\Phi$ tăng $\\Rightarrow \\vec{B}_c$ ngược chiều $\\vec{B}_0$; nếu $\\Phi$ giảm $\\Rightarrow \\vec{B}_c$ cùng chiều $\\vec{B}_0$.\n- **Suất điện động cảm ứng:** $e_c = -\\frac{\\Delta \\Phi}{\\Delta t}$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/VFPt_cylindrical_magnet_thumb.svg/520px-VFPt_cylindrical_magnet_thumb.svg.png",
        "caption": "Đường sức từ trường xung quanh nam châm và khung dây dẫn",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:VFPt_cylindrical_magnet_thumb.svg"
      }
    },
    {
      "id": "BG_LI_TT_05_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Điều kiện xuất hiện dòng điện cảm ứng: Từ thông Φ qua mạch kín biến thiên",
        "Định luật Lenz: Từ trường cảm ứng chống lại sự biến thiên của từ thông ban đầu",
        "Định luật Faraday: e_c = -ΔΦ/Δt; Độ lớn |e_c| = |ΔΦ/Δt|"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_TT_05_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 5: Hiện tượng cảm ứng điện từ & Suất điện động cảm ứng**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_TT_06": [
    {
      "id": "BG_LI_TT_06_KP_1",
      "order": 1,
      "title": "Suất điện động và Dòng điện xoay chiều (MAP Study - Ch3 Bài 9-10)",
      "category": "khai_niem",
      "content": "Cho khung dây $N$ vòng diện tích $S$ quay đều với tốc độ góc $\\omega$ trong từ trường đều $\\vec{B}$ quanh trục vuông góc với $\\vec{B}$:\n$$e = -\\Phi' = \\omega N B S \\sin(\\omega t + \\varphi)$$\n- Ampe kế và vôn kế xoay chiều đo **giá trị hiệu dụng**: $I = \\frac{I_0}{\\sqrt{2}}$, $U = \\frac{U_0}{\\sqrt{2}}$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/VFPt_cylindrical_magnet_thumb.svg/520px-VFPt_cylindrical_magnet_thumb.svg.png",
        "caption": "Đường sức từ trường xung quanh nam châm và khung dây dẫn",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:VFPt_cylindrical_magnet_thumb.svg"
      }
    },
    {
      "id": "BG_LI_TT_06_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Suất điện động xoay chiều: e = ωNBS·sin(ωt + φ) = E₀·cos(ωt + φ - π/2)",
        "Giá trị hiệu dụng: I = I₀/√2; U = U₀/√2; E = E₀/√2",
        "Tần số dòng điện dân dụng Việt Nam: f = 50 Hz (ω = 100π rad/s)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_TT_06_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 6: Nguyên tắc tạo ra dòng điện xoay chiều & Giá trị hiệu dụng**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_TT_07": [
    {
      "id": "BG_LI_TT_07_KP_1",
      "order": 1,
      "title": "Máy phát điện xoay chiều (MAP Study - Ch3 Bài 11)",
      "category": "khai_niem",
      "content": "- Hoạt động dựa trên hiện tượng cảm ứng điện từ.\n- Có 2 kiểu cấu tạo: **Phần ứng quay, phần cảm cố định** (phải dùng vành khuyên – chổi quét) và **Phần cảm quay (roto nam châm), phần ứng cố định (stato)** dùng cho máy công suất lớn.\n- Tần số phát ra: $f = n p$ ($n$ vòng/s, $p$ cặp cực).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/VFPt_cylindrical_magnet_thumb.svg/520px-VFPt_cylindrical_magnet_thumb.svg.png",
        "caption": "Đường sức từ trường xung quanh nam châm và khung dây dẫn",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:VFPt_cylindrical_magnet_thumb.svg"
      }
    },
    {
      "id": "BG_LI_TT_07_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Cấu tạo gồm Phần cảm (tạo từ trường) và Phần ứng (cuộn dây tạo suất điện động)",
        "Tần số dòng điện do máy p cặp cực quay n vòng/giây phát ra: f = n·p (n tính theo vòng/phút: f = n·p/60)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_TT_07_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 7: Máy phát điện xoay chiều một pha**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_TT_08": [
    {
      "id": "BG_LI_TT_08_KP_1",
      "order": 1,
      "title": "Nguyên lí và Công thức Máy biến áp (MAP Study - Ch3 Bài 12)",
      "category": "khai_niem",
      "content": "- Cấu tạo gồm 2 cuộn dây có số vòng $N_1$ (sơ cấp), $N_2$ (thứ cấp) quấn trên cùng lõi thép kĩ thuật điện ghép lá (chống dòng điện xoáy Foucault).\n- Đối với máy biến áp lí tưởng: $\\frac{U_1}{U_2} = \\frac{N_1}{N_2} = \\frac{I_2}{I_1}$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/VFPt_cylindrical_magnet_thumb.svg/520px-VFPt_cylindrical_magnet_thumb.svg.png",
        "caption": "Đường sức từ trường xung quanh nam châm và khung dây dẫn",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:VFPt_cylindrical_magnet_thumb.svg"
      }
    },
    {
      "id": "BG_LI_TT_08_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Tỉ số máy biến áp lí tưởng: U₁/U₂ = E₁/E₂ = N₁/N₂ = I₂/I₁",
        "N₂ > N₁: Máy tăng áp; N₂ < N₁: Máy hạ áp"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_TT_08_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 8: Máy biến áp lí tưởng**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_TT_09": [
    {
      "id": "BG_LI_TT_09_KP_1",
      "order": 1,
      "title": "Biện pháp giảm hao phí truyền tải (MAP Study - Ch3 Bài 13)",
      "category": "khai_niem",
      "content": "$$\\Delta P = I^2 R = \\frac{P^2 R}{U^2 \\cos^2\\varphi}$$\nVì giảm điện trở $R$ đòi hỏi tiết diện dây đồng/nhôm lớn rất tốn kém, giải pháp tối ưu là **dùng máy tăng áp nâng điện áp $U$ ở nơi phát** trước khi đưa lên đường dây cao thế.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/VFPt_cylindrical_magnet_thumb.svg/520px-VFPt_cylindrical_magnet_thumb.svg.png",
        "caption": "Đường sức từ trường xung quanh nam châm và khung dây dẫn",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:VFPt_cylindrical_magnet_thumb.svg"
      }
    },
    {
      "id": "BG_LI_TT_09_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Công suất hao phí trên đường dây điện trở R: ΔP = I²·R = (P²·R) / (U²·cos²φ)",
        "Để giảm hao phí N² lần ở công suất phát không đổi ⟹ cần tăng điện áp hiệu dụng U lên N lần"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_TT_09_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 9: Truyền tải điện năng đi xa**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_TT_10": [
    {
      "id": "BG_LI_TT_10_KP_1",
      "order": 1,
      "title": "Điện từ trường và Thuyết Maxwell (MAP Study - Ch3 Bài 14)",
      "category": "khai_niem",
      "content": "- Từ trường biến thiên theo thời gian sinh ra điện trường xoáy; điện trường biến thiên theo thời gian sinh ra từ trường. Hai trường gắn bó mật thiết gọi là **điện từ trường**.\n- **Sóng điện từ:** Là sóng ngang ($\\vec{E} \\perp \\vec{B} \\perp \\vec{v}$), truyền được trong mọi môi trường kể cả chân không với vận tốc ánh sáng $c = 3\\cdot 10^8\\text{ m/s}$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0c/VFPt_cylindrical_magnet_thumb.svg/520px-VFPt_cylindrical_magnet_thumb.svg.png",
        "caption": "Đường sức từ trường xung quanh nam châm và khung dây dẫn",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:VFPt_cylindrical_magnet_thumb.svg"
      }
    },
    {
      "id": "BG_LI_TT_10_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "3 vectơ E, B, v theo thứ tự tạo tam diện thuận (đồng pha tại mọi điểm)",
        "Sóng điện từ là sóng ngang, truyền được trong chân không với vận tốc c ≈ 3·10⁸ m/s; λ = c/f = c·T"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_TT_10_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 10: Điện từ trường & Sóng điện từ**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_HN_01": [
    {
      "id": "BG_LI_HN_01_KP_1",
      "order": 1,
      "title": "Cấu tạo hạt nhân nguyên tử (MAP Study - Ch4 Bài 1)",
      "category": "khai_niem",
      "content": "- Thí nghiệm tán xạ hạt $\\alpha$ trên lá vàng mỏng của Rutherford chứng minh nguyên tử có **hạt nhân** mang điện dương rất nhỏ nằm ở tâm.\n- Hạt nhân $^A_Z X$ gồm $Z$ proton ($+e$) và $N = A - Z$ neutron (trung hòa). Khối lượng hạt nhân tính bằng đơn vị khối lượng nguyên tử $\\text{amu}$ ($1\\text{ amu} \\approx 931{,}5\\text{ MeV}/c^2$).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/15/Nuclear_fission.svg/520px-Nuclear_fission.svg.png",
        "caption": "Sơ đồ cơ chế phản ứng phân hạch dây chuyền của hạt nhân Uranium-235",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Nuclear_fission.svg"
      }
    },
    {
      "id": "BG_LI_HN_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Kí hiệu hạt nhân: ᴬ_Z X với Z = số proton, A = Z + N là số nucleon (số khối)",
        "Bán kính hạt nhân gần đúng: R = 1,2·10⁻¹⁵ · A^(1/3) (m)",
        "Đồng vị: Các hạt nhân có cùng số Z (cùng vị trí trong BTH) nhưng khác số neutron N (khác A)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_HN_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 1: Mở đầu về cấu trúc hạt nhân & Đồng vị**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_HN_02": [
    {
      "id": "BG_LI_HN_02_KP_1",
      "order": 1,
      "title": "Độ hụt khối và Độ bền vững hạt nhân (MAP Study - Ch4 Bài 2)",
      "category": "khai_niem",
      "content": "- Khối lượng hạt nhân luôn nhỏ hơn tổng khối lượng các nucleon cấu tạo thành nó một lượng $\\Delta m = [Z m_p + (A-Z)m_n] - m_X$.\n- **Năng lượng liên kết riêng** $\\varepsilon = \\frac{W_{lk}}{A}$ là tiêu chí đánh giá mức độ bền vững của hạt nhân (các hạt nhân có số khối $50 < A < 80$ bền vững nhất, tiêu biểu là $^{56}_{26}\\text{Fe}$ đạt $\\approx 8{,}8\\text{ MeV/nucleon}$).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/15/Nuclear_fission.svg/520px-Nuclear_fission.svg.png",
        "caption": "Sơ đồ cơ chế phản ứng phân hạch dây chuyền của hạt nhân Uranium-235",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Nuclear_fission.svg"
      }
    },
    {
      "id": "BG_LI_HN_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Hệ thức Einstein: E = m·c² (1 amu·c² ≈ 931,5 MeV)",
        "Độ hụt khối: Δm = [Z·m_p + (A-Z)·m_n] - m_X",
        "Năng lượng liên kết: W_lk = Δm·c²; Năng lượng liên kết riêng: ε = W_lk / A (càng lớn hạt nhân càng bền vững)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_HN_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 2: Độ hụt khối & Năng lượng liên kết hạt nhân**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_HN_03": [
    {
      "id": "BG_LI_HN_03_KP_1",
      "order": 1,
      "title": "Phản ứng hạt nhân (MAP Study - Ch4 Bài 3)",
      "category": "khai_niem",
      "content": "Xét phản ứng $A_1 + A_2 \\to A_3 + A_4$:\n- Áp dụng bảo toàn điện tích $Z$ và số nucleon $A$ (lưu ý **không có định luật bảo toàn khối lượng nghỉ** và **không bảo toàn số proton riêng**).\n- Năng lượng tỏa/thu: $\\Delta E = (m_{\\text{trước}} - m_{\\text{sau}})c^2 = (K_{\\text{sau}} - K_{\\text{trước}})$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/15/Nuclear_fission.svg/520px-Nuclear_fission.svg.png",
        "caption": "Sơ đồ cơ chế phản ứng phân hạch dây chuyền của hạt nhân Uranium-235",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Nuclear_fission.svg"
      }
    },
    {
      "id": "BG_LI_HN_03_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "4 Định luật bảo toàn: Điện tích (Z₁+Z₂=Z₃+Z₄), Số khối (A₁+A₂=A₃+A₄), Năng lượng toàn phần, Động lượng",
        "Năng lượng phản ứng: ΔE = (m_trước - m_sau)·c² = (W_lk sau - W_lk trước)",
        "ΔE > 0: Phản ứng tỏa năng lượng; ΔE < 0: Phản ứng thu năng lượng"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_HN_03_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 3: Phản ứng hạt nhân & Các định luật bảo toàn**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_HN_04": [
    {
      "id": "BG_LI_HN_04_KP_1",
      "order": 1,
      "title": "Kĩ thuật giải bài toán va chạm hạt nhân (MAP Study - Ch4 Bài 3)",
      "category": "khai_niem",
      "content": "- Kết hợp đồng thời **Bảo toàn động lượng** $\\vec{p}_1 + \\vec{p}_2 = \\vec{p}_3 + \\vec{p}_4$ và **Bảo toàn năng lượng toàn phần** $K_1 + K_2 + \\Delta E = K_3 + K_4$.\n- Thay thế $p^2 = 2mK \\approx 2AK$ (khi tính tỉ số khối lượng gần đúng theo số khối $A$).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/15/Nuclear_fission.svg/520px-Nuclear_fission.svg.png",
        "caption": "Sơ đồ cơ chế phản ứng phân hạch dây chuyền của hạt nhân Uranium-235",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Nuclear_fission.svg"
      }
    },
    {
      "id": "BG_LI_HN_04_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Hệ thức động lượng và động năng hạt nhân: p² = 2·m·K",
        "Cơ chế dùng bảo toàn động lượng p_A + p_B = p_C + p_D tìm góc hoặc động năng sản phẩm"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_HN_04_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 3 (Luyện tập): Bài toán Động năng & Định luật bảo toàn**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_HN_05": [
    {
      "id": "BG_LI_HN_05_KP_1",
      "order": 1,
      "title": "Cơ chế Phản ứng phân hạch (MAP Study - Ch4 Bài 4)",
      "category": "khai_niem",
      "content": "- Phản ứng phân hạch tỏa năng lượng rất lớn ($\\approx 200\\text{ MeV}$ mỗi phân hạch $^{235}\\text{U}$).\n- Trong nhà máy điện hạt nhân, dùng **thanh điều khiển** chứa Bo hoặc Cadimi hấp thụ bớt neutron để duy trì $k = 1$ ổn định, an toàn.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/15/Nuclear_fission.svg/520px-Nuclear_fission.svg.png",
        "caption": "Sơ đồ cơ chế phản ứng phân hạch dây chuyền của hạt nhân Uranium-235",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Nuclear_fission.svg"
      }
    },
    {
      "id": "BG_LI_HN_05_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Phân hạch: Hạt nhân nặng (²³⁵U, ²³⁹Pu) hấp thụ neutron chậm → vỡ thành 2 hạt nhân trung bình + k neutron (k=2..3)",
        "Điều kiện phản ứng dây chuyền tự duy trì: Hệ số nhân neutron k ≥ 1 (khối lượng ≥ m_tới hạn)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_HN_05_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 4: Phản ứng phân hạch và Nhà máy điện hạt nhân**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_HN_06": [
    {
      "id": "BG_LI_HN_06_KP_1",
      "order": 1,
      "title": "Các tia phóng xạ & Định luật phóng xạ (MAP Study - Ch4 Bài 6)",
      "category": "khai_niem",
      "content": "- **Tia $\\alpha$ ($^4_2\\text{He}$):** Lệch ít trong điện/từ trường, đâm xuyên yếu, ion hóa mạnh.\n- **Tia $\\beta^-$ ($^0_{-1}e$) và $\\beta^+$ ($^0_{+1}e$):** Hạt electron / positron tốc độ cao.\n- **Tia $\\gamma$:** Sóng điện từ bước sóng cực ngắn, không mang điện, không bị lệch trong điện/từ trường.\n- **Số hạt nhân còn lại:** $N(t) = N_0\\cdot 2^{-t/T}$; **Số hạt bị phân rã:** $\\Delta N = N_0(1 - 2^{-t/T})$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/15/Nuclear_fission.svg/520px-Nuclear_fission.svg.png",
        "caption": "Sơ đồ cơ chế phản ứng phân hạch dây chuyền của hạt nhân Uranium-235",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Nuclear_fission.svg"
      }
    },
    {
      "id": "BG_LI_HN_06_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Định luật phóng xạ: N(t) = N₀·2^(-t/T) = N₀·e^(-λt); m(t) = m₀·2^(-t/T)",
        "Hằng số phóng xạ: λ = ln(2)/T ≈ 0,693/T",
        "Độ phóng xạ: H = λ·N (Đơn vị Becquerel: 1 Bq = 1 phân rã/s; 1 Ci = 3,7·10¹⁰ Bq)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_HN_06_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 5: Hiện tượng Phóng xạ & Định luật phóng xạ**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_HN_07": [
    {
      "id": "BG_LI_HN_07_KP_1",
      "order": 1,
      "title": "Phản ứng nhiệt hạch & Ứng dụng phóng xạ (MAP Study - Ch4 Bài 5-6)",
      "category": "khai_niem",
      "content": "- So với phân hạch, nhiệt hạch tỏa năng lượng trên mỗi $1\\text{ kg}$ nhiên liệu **lớn hơn gấp nhiều lần**, nguồn nhiên liệu deuterium/tritium dồi dào và sạch hơn về chất thải phóng xạ.\n- **Ứng dụng đồng vị phóng xạ:** Xác định niên đại cổ vật bằng $^{14}_{6}\\text{C}$ ($T = 5730\\text{ năm}$), chẩn đoán hình ảnh PET/SPECT và xạ trị ung thư trong y học hạt nhân.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/15/Nuclear_fission.svg/520px-Nuclear_fission.svg.png",
        "caption": "Sơ đồ cơ chế phản ứng phân hạch dây chuyền của hạt nhân Uranium-235",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Nuclear_fission.svg"
      }
    },
    {
      "id": "BG_LI_HN_07_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Phản ứng nhiệt hạch: Kết hợp 2 hạt nhân nhẹ (²H + ³H → ⁴He + n) ở nhiệt độ cực cao (~10⁸ K)",
        "3 Nguyên tắc an toàn phóng xạ: Giữ khoảng cách đủ xa, Che chắn đủ dày (chì/bê tông), Giảm thời gian phơi nhiễm"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_HN_07_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 6: Phản ứng nhiệt hạch & An toàn phóng xạ**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_DD_01": [
    {
      "id": "BG_LI_DD_01_KP_1",
      "order": 1,
      "title": "Dao động nhiệt và Năng lượng phân tử (Chủ đề liên thông THPT)",
      "category": "khai_niem",
      "content": "- Trong chất rắn kết tinh, các phân tử dao động điều hòa quanh vị trí cân bằng cố định; khi nhiệt độ $T$ tăng, biên độ dao động nhiệt tăng làm vật rắn nở ra và tiến tới phá vỡ cấu trúc mạng tinh thể tại nhiệt độ nóng chảy.\n- Chuyển động điều hòa $x = A\\cos(\\omega t + \\varphi)$ liên thông trực tiếp với biểu thức từ thông $\\Phi(t) = NBS\\cos(\\omega t + \\varphi)$ và suất điện động cảm ứng xoay chiều trong Chương III Vật lí 12.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Phase_change_-_en.svg/560px-Phase_change_-_en.svg.png",
        "caption": "Sơ đồ các quá trình chuyển thể giữa rắn, lỏng và khí",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Phase_change_-_en.svg"
      }
    },
    {
      "id": "BG_LI_DD_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Động năng tịnh tiến trung bình phân tử: E_đ = (3/2)kT",
        "Năng lượng dao động & nội năng: ΔU = A + Q"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_DD_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Ôn tập Liên thông: Động học phân tử & Dao động nhiệt**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_LI_SD_01": [
    {
      "id": "BG_LI_SD_01_KP_1",
      "order": 1,
      "title": "Sóng điện từ trong chương trình lớp 12",
      "category": "khai_niem",
      "content": "- Điện trường biến thiên và từ trường biến thiên lan truyền trong không gian tạo thành **sóng điện từ** — sóng ngang mang năng lượng với tốc độ $c = 3\\cdot 10^8\\text{ m/s}$ trong chân không.\n- Trong truyền thông vệ tinh và wifi/5G, các dải sóng vô tuyến ngắn và cực ngắn truyền tín hiệu thông tin xuyên tầng khí quyển.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/0/0b/Phase_change_-_en.svg/560px-Phase_change_-_en.svg.png",
        "caption": "Sơ đồ các quá trình chuyển thể giữa rắn, lỏng và khí",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Phase_change_-_en.svg"
      }
    },
    {
      "id": "BG_LI_SD_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Bước sóng sóng điện từ chân không: λ = c/f = c·T (c = 3·10⁸ m/s)",
        "E và B vuông góc và đồng pha trong sóng điện từ"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_LI_SD_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Ôn tập Liên thông: Sóng điện từ và Dao động điện từ không gian**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_HUUCO_01": [
    {
      "id": "BG_HOA_HUUCO_01_KP_1",
      "order": 1,
      "title": "Ester (CĐ 15 - Cẩm nang Hóa học THPT 2026)",
      "category": "khai_niem",
      "content": "- **Khái niệm & Danh pháp:** Thay nhóm $-OH$ ở nhóm carboxyl của carboxylic acid bằng nhóm $-OR'$ thu được ester $RCOOR'$. Gọi tên: *Tên gốc $R'$ + tên gốc acid $RCOO$ đổi đuôi -ic thành -ate* (ví dụ $CH_3COOC_2H_5$: ethyl acetate).\n- **Phổ hồng ngoại (IR):** Ester có tín hiệu đặc trưng ở vùng liên kết $C=O$ ($1750 - 1715\\text{ cm}^{-1}$) và $C-O$ ($1300 - 1000\\text{ cm}^{-1}$), không có đỉnh dao động rộng $O-H$.\n- **Tính chất hóa học:** Thủy phân trong môi trường acid (thuận nghịch) hoặc trong môi trường kiềm (**xà phòng hóa**, phản ứng một chiều). Chú ý ester có gốc vinyl ($-CH=CH_2$) thủy phân ra aldehyde; ester của phenol tác dụng với $NaOH$ theo tỉ lệ $1:2$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Ester-general.svg/440px-Ester-general.svg.png",
        "caption": "Công thức cấu tạo tổng quát của nhóm chức Ester R-COO-R'",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ester-general.svg"
      }
    },
    {
      "id": "BG_HOA_HUUCO_01_KP_2",
      "order": 2,
      "title": "Lipid và Chất béo",
      "category": "phuong_phap",
      "content": "- **Chất béo** là triester của glycerol với acid béo mạch dài không phân nhánh (palmitic $C_{15}H_{31}COOH$, stearic $C_{17}H_{35}COOH$, oleic $C_{17}H_{33}COOH$, linoleic $C_{17}H_{31}COOH$).\n- Chất béo lỏng (chứa gốc không no như triolein) có thể cộng $H_2$ ($Ni, t^\\circ$) tạo chất béo rắn (bơ nhân tạo).",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_HOA_HUUCO_01_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Ester no, đơn chức, mạch hở: C_n H_(2n) O₂ (n ≥ 2), dạng RCOOR'",
        "Phản ứng ester hóa (thuận nghịch, H₂SO₄ đặc, t°): RCOOH + R'OH ⇌ RCOOR' + H₂O",
        "Xà phòng hóa hoàn toàn ester: RCOOR' + NaOH → RCOONa + R'OH",
        "Chất béo (triacylglycerol): (RCOO)₃C₃H₅ + 3NaOH → 3RCOONa + C₃H₅(OH)₃"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_HOA_HUUCO_01_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 1: Ester – Lipid: Cấu tạo, danh pháp và phản ứng thủy phân**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_HOA_02": [
    {
      "id": "BG_HOA_02_KP_1",
      "order": 1,
      "title": "Cấu tạo và Cơ chế hoạt động",
      "category": "khai_niem",
      "content": "- Phân tử xà phòng và chất giặt rửa đều gồm **đầu phân cực (ưa nước)** và **đuôi hydrocarbon dài không phân cực (kị nước / ưa dầu)**.\n- **Lưu ý nước cứng:** Xà phòng tạo kết tủa $(RCOO)_2Ca, (RCOO)_2Mg$ khi gặp nước cứng (chứa $Ca^{2+}, Mg^{2+}$) nên giảm khả năng giặt rửa; chất giặt rửa tổng hợp dùng được ngay cả trong nước cứng.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Ester-general.svg/440px-Ester-general.svg.png",
        "caption": "Công thức cấu tạo tổng quát của nhóm chức Ester R-COO-R'",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ester-general.svg"
      }
    },
    {
      "id": "BG_HOA_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Xà phòng: Muối sodium hoặc potassium của acid béo (C₁₅H₃₁COONa, C₁₇H₃₅COOK)",
        "Chất giặt rửa tổng hợp: Muối sodium alkylbenzenesulfonate hoặc alkylsulfate (R-SO₃Na)",
        "Cơ chế giặt rửa: Đầu ưa nước (-COO⁻, -SO₃⁻) hướng ra nước, đuôi kị nước (R-) bám dầu mỡ"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 2: Xà phòng và Chất giặt rửa tổng hợp**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_03": [
    {
      "id": "BG_HOA_03_KP_1",
      "order": 1,
      "title": "Hệ thống hóa phản ứng trọng tâm Chương I",
      "category": "khai_niem",
      "content": "- Nhận diện sản phẩm thủy phân đặc biệt: $HCOOR'$ có phản ứng thuốc thử Tollens; ester no có $C=O$ không làm mất màu nước bromine.\n- **Công thức bảo toàn khối lượng (Cẩm nang Hóa 2026 - CĐ1):** $m_{\\text{ester}} + m_{\\text{NaOH}} = m_{\\text{rắn}} + m_{\\text{alcohol}}$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Ester-general.svg/440px-Ester-general.svg.png",
        "caption": "Công thức cấu tạo tổng quát của nhóm chức Ester R-COO-R'",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ester-general.svg"
      }
    },
    {
      "id": "BG_HOA_03_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Đếm đồng phân ester no đơn C_n H_(2n) O₂: 2^(n-2) với 2 ≤ n ≤ 4",
        "Bảo toàn khối lượng thủy phân: m_ester + m_kiềm = m_muối + m_alcohol (+ m_H₂O nếu ester phenol)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_03_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 3: Ôn tập Chương I Ester – Lipid & Phương pháp giải bài tập**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_04": [
    {
      "id": "BG_HOA_04_KP_1",
      "order": 1,
      "title": "Cấu tạo Glucose và Fructose (CĐ 16 - Carbohydrate)",
      "category": "khai_niem",
      "content": "- **Glucose:** Là aldohexose, tồn tại chủ yếu ở dạng mạch vòng 6 cạnh ($\\alpha$- và $\\beta$-glucose) cân bằng với dạng mạch hở chứa 1 nhóm $-CHO$ và 5 nhóm $-OH$.\n- **Fructose:** Là ketohexose, đồng phân của glucose; trong môi trường kiềm chuyển hóa một phần sang glucose nên **cùng tham gia phản ứng tráng bạc với thuốc thử Tollens**.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/22/Alpha-D-Glucopyranose.svg/440px-Alpha-D-Glucopyranose.svg.png",
        "caption": "Cấu trúc mạch vòng 6 cạnh của phân tử α-D-Glucose",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Alpha-D-Glucopyranose.svg"
      }
    },
    {
      "id": "BG_HOA_04_KP_2",
      "order": 2,
      "title": "Phản ứng đặc trưng phân biệt Glucose và Fructose",
      "category": "phuong_phap",
      "content": "- Chỉ **glucose** làm mất màu dung dịch nước bromine (oxi hóa nhóm $-CHO$ thành $-COOH$, tạo gluconic acid); **fructose** không phản ứng với nước bromine.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_HOA_04_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Glucose & Fructose (Monosaccharide): C₆H₁₂O₆ (M = 180)",
        "Hòa tan Cu(OH)₂ ở nhiệt độ thường → dung dịch xanh lam (tính chất polyalcohol)",
        "Thuốc thử Tollens ([Ag(NH₃)₂]OH): 1 C₆H₁₂O₆ → 2 Ag↓ (cả glucose và fructose đều tráng bạc)",
        "Glucose mất màu nước bromine (fructose KHÔNG làm mất màu Br₂)"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_HOA_04_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 4: Giới thiệu Carbohydrate — Glucose và Fructose**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_HOA_05": [
    {
      "id": "BG_HOA_05_KP_1",
      "order": 1,
      "title": "Điểm giống và khác giữa Saccharose & Maltose",
      "category": "khai_niem",
      "content": "- Đều hòa tan $Cu(OH)_2$ ở nhiệt độ thường tạo phức xanh lam và đều thủy phân trong môi trường acid.\n- **Saccharose** tạo bởi 1 gốc $\\alpha$-glucose và 1 gốc $\\beta$-fructose qua liên kết glycoside ở $C_1 - C_2$, **không còn nhóm $-OH$ hemiacetal** $\\Rightarrow$ **không mở vòng**, **không tráng bạc**.\n- **Maltose** tạo bởi 2 gốc $\\alpha$-glucose ($C_1 - C_4$), **vẫn mở vòng được** $\\Rightarrow$ **có phản ứng tráng bạc**.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/22/Alpha-D-Glucopyranose.svg/440px-Alpha-D-Glucopyranose.svg.png",
        "caption": "Cấu trúc mạch vòng 6 cạnh của phân tử α-D-Glucose",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Alpha-D-Glucopyranose.svg"
      }
    },
    {
      "id": "BG_HOA_05_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Saccharose & Maltose: C₁₂H₂₂O₁₁ (M = 342)",
        "Thủy phân Saccharose (H⁺, t°): C₁₂H₂₂O₁₁ + H₂O → C₆H₁₂O₆ (glucose) + C₆H₁₂O₆ (fructose)",
        "Thủy phân Maltose: C₁₂H₂₂O₁₁ + H₂O → 2 C₆H₁₂O₆ (glucose)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_05_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 5: Saccharose và Maltose (Disaccharide)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_06": [
    {
      "id": "BG_HOA_06_KP_1",
      "order": 1,
      "title": "So sánh Tinh bột và Cellulose",
      "category": "khai_niem",
      "content": "- **Tinh bột:** Gồm **amylose** (mạch không phân nhánh, $\\alpha$-1,4-glycoside, cuộn xoắn bắt $I_2$ cho màu xanh tím) và **amylopectin** (mạch phân nhánh thêm liên kết $\\alpha$-1,6-glycoside).\n- **Cellulose:** Cấu tạo từ các mắt xích **$\\beta$-glucose** nối nhau bằng liên kết $\\beta$-1,4-glycoside thành sợi dài rất bền, không tan trong nước và dung môi thông thường (chỉ tan trong nước Schweizer). Thủy phân hoàn toàn thu được glucose.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/22/Alpha-D-Glucopyranose.svg/440px-Alpha-D-Glucopyranose.svg.png",
        "caption": "Cấu trúc mạch vòng 6 cạnh của phân tử α-D-Glucose",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Alpha-D-Glucopyranose.svg"
      }
    },
    {
      "id": "BG_HOA_06_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Tinh bột & Cellulose: (C₆H₁₀O₅)_n (M_mắc xích = 162)",
        "Phản ứng màu đặc trưng: Tinh bột (amylose xoắn lò xo) + dung dịch I₂ → màu xanh tím",
        "Cellulose tan trong nước Schweizer [Cu(NH₃)₄](OH)₂ và phản ứng HNO₃ đặc tạo cellulose trinitrate"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_06_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 6: Tinh bột và Cellulose (Polysaccharide)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_07": [
    {
      "id": "BG_HOA_07_KP_1",
      "order": 1,
      "title": "Tổng hợp sơ đồ chuyển hóa & Kĩ thuật tính toán",
      "category": "khai_niem",
      "content": "- Sơ đồ thực tế sản xuất ethanol sinh học từ tinh bột/cellulose: $(C_6H_{10}O_5)_n \\xrightarrow{+nH_2O} nC_6H_{12}O_6 \\xrightarrow{\\text{enzyme}} 2nC_2H_5OH + 2nCO_2$.\n- Áp dụng **Phải Nhân – Trái Chia** (Trang 47 Cẩm nang Hóa 2026) để tính chính xác khối lượng nguyên liệu hoặc sản phẩm qua nhiều giai đoạn có hiệu suất $H\\%$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/22/Alpha-D-Glucopyranose.svg/440px-Alpha-D-Glucopyranose.svg.png",
        "caption": "Cấu trúc mạch vòng 6 cạnh của phân tử α-D-Glucose",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Alpha-D-Glucopyranose.svg"
      }
    },
    {
      "id": "BG_HOA_07_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Chuỗi lên men: (C₆H₁₀O₅)_n → C₆H₁₂O₆ → 2 C₂H₅OH + 2 CO₂",
        "Quy tắc Phải Nhân - Trái Chia khi tính theo hiệu suất H%"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_07_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 7: Ôn tập Chương II Carbohydrate & Hiệu suất lên men**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_08": [
    {
      "id": "BG_HOA_08_KP_1",
      "order": 1,
      "title": "Tính chất đặc trưng của Amine (CĐ 17)",
      "category": "khai_niem",
      "content": "- Bậc của amine bằng **số gốc hydrocarbon gắn trực tiếp vào nguyên tử Nitrogen**.\n- Amine mạch hở tan tốt (các chất đầu ở thể khí, mùi khai tanh như $CH_3NH_2$), làm **xanh quỳ tím / hồng phenolphthalein** và phản ứng với acid $HCl$, $Cu(OH)_2$ (tạo phức xanh lam).\n- Aniline tác dụng với nước bromine tạo **kết tủa trắng 2,4,6-tribromoaniline**.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/ce/AminoAcidball.svg/440px-AminoAcidball.svg.png",
        "caption": "Cấu trúc tổng quát của một α-amino acid chứa nhóm -NH2 và -COOH",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:AminoAcidball.svg"
      }
    },
    {
      "id": "BG_HOA_08_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Aniline (C₆H₅NH₂) ít tan trong nước, KHÔNG làm đổi màu quì tím, phản ứng Br₂ → kết tủa trắng 2,4,6-tribromoaniline",
        "Lực base: Amine béo (CH₃NH₂, C₂H₅NH₂) > NH₃ > Aniline (C₆H₅NH₂)",
        "Amine bậc I tác dụng HNO₂ (0–5°C): R-NH₂ + HNO₂ → R-OH + N₂↑ + H₂O"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_08_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 8: Amine — Cấu tạo, bậc amine và tính base**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_09": [
    {
      "id": "BG_HOA_09_KP_1",
      "order": 1,
      "title": "Amino acid — Tính lưỡng tính & Điện di (CĐ 17)",
      "category": "khai_niem",
      "content": "- **Cần thuộc phân tử khối:** Gly ($75$), Ala ($89$), Val ($117$), Lys ($146$, có 2 nhóm $-NH_2$ nên làm quì hóa xanh), Glu ($147$, có 2 nhóm $-COOH$ nên làm quì hóa đỏ).\n- **Tính điện di:** Tại $pH < pI$, amino acid tích điện dương di chuyển về **cực âm**; tại $pH > pI$, di chuyển về **cực dương**; tại điểm đẳng điện $pH = pI$ thì không di chuyển.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/ce/AminoAcidball.svg/440px-AminoAcidball.svg.png",
        "caption": "Cấu trúc tổng quát của một α-amino acid chứa nhóm -NH2 và -COOH",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:AminoAcidball.svg"
      }
    },
    {
      "id": "BG_HOA_09_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Amino acid: H₂N-R-COOH có tính lưỡng tính, tồn tại chủ yếu dạng ion lưỡng cực H₃N⁺-R-COO⁻",
        "Peptide có từ 2 liên kết peptide trở lên (tripeptide trở lên) có phản ứng màu biuret với Cu(OH)₂/OH⁻ → màu tím"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_09_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 9: Amino acid và Peptide**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_10": [
    {
      "id": "BG_HOA_10_KP_1",
      "order": 1,
      "title": "Protein và Vai trò của Enzyme",
      "category": "khai_niem",
      "content": "- Protein gồm một hay nhiều chuỗi polypeptide gấp cuộn tạo cấu trúc bậc 1, 2, 3, 4. Khi bị **đông tụ** bởi nhiệt độ cao hoặc $H^+/OH^-$, cấu trúc không gian bị phá vỡ.\n- **Enzyme** đa số bản chất là protein đóng vai trò chất xúc tác sinh học đặc hiệu cao cho các phản ứng chuyển hóa ở nhiệt độ sinh lí.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/c/ce/AminoAcidball.svg/440px-AminoAcidball.svg.png",
        "caption": "Cấu trúc tổng quát của một α-amino acid chứa nhóm -NH2 và -COOH",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:AminoAcidball.svg"
      }
    },
    {
      "id": "BG_HOA_10_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Protein hình sợi (keratin, collagen, fibroin tơ) không tan trong nước; Protein hình cầu (albumin, hemoglobin) tan tạo dung dịch keo",
        "Đông tụ protein khi đun nóng hoặc gặp acid/base/muối kim loại nặng; Phản ứng màu biuret (tím) và HNO₃ (vàng)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_10_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 10: Protein và Enzyme**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_12": [
    {
      "id": "BG_HOA_12_KP_1",
      "order": 1,
      "title": "Phân loại và Phương pháp điều chế Polymer (CĐ 18)",
      "category": "khai_niem",
      "content": "- **Mạch không nhánh:** PE, PP, PVC, PS, Amylose, Cellulose.\n- **Mạch phân nhánh:** Amylopectin, Glycogen.\n- **Mạng không gian:** Cao su lưu hóa, Nhựa bakelite (PPF).\n- Phản ứng giữ nguyên mạch (thủy phân tinh bột, cộng HCl vào cao su) và phản ứng cắt mạch, khâu mạch.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Ester-general.svg/440px-Ester-general.svg.png",
        "caption": "Công thức cấu tạo tổng quát của nhóm chức Ester R-COO-R'",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ester-general.svg"
      }
    },
    {
      "id": "BG_HOA_12_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Trùng hợp: Monomer phải có liên kết bội (C=C) hoặc vòng kém bền (caprolactam)",
        "Trùng ngưng: Monomer phải có ít nhất 2 nhóm chức có khả năng phản ứng tách H₂O (nylon-6,6; PET)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_12_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 12: Đại cương về Polymer (Cấu trúc & Tổng hợp)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_13": [
    {
      "id": "BG_HOA_13_KP_1",
      "order": 1,
      "title": "Các loại Vật liệu Polymer (CĐ 18)",
      "category": "khai_niem",
      "content": "- **Chất dẻo & Vật liệu composite:** Composite gồm polymer nền (nhựa nhiệt rắn) và vật liệu cốt (sợi carbon, sợi thủy tinh).\n- **Tơ:** Tơ thiên nhiên (bông, tơ tằm, len); Tơ bán tổng hợp (visco, acetate); Tơ tổng hợp (capron, nylon-6,6, nitron).\n- **Cao su:** Cao su thiên nhiên (polyisoprene dạng *cis*), cao su buna (từ buta-1,3-diene), cao su buna-S và cao su buna-N.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Ester-general.svg/440px-Ester-general.svg.png",
        "caption": "Công thức cấu tạo tổng quát của nhóm chức Ester R-COO-R'",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ester-general.svg"
      }
    },
    {
      "id": "BG_HOA_13_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Chất dẻo: PE, PP, PVC, PMMA (thủy tinh hữu cơ), Poly(phenol formaldehyde)",
        "Tơ tổng hợp: Nylon-6,6 (trùng ngưng), Tơ nitron/olon (trùng hợp acrylonitrile)",
        "Tơ bán tổng hợp (nhân tạo): Tơ visco, Tơ cellulose acetate"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_13_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 13: Vật liệu Polymer (Chất dẻo, Tơ, Cao su & Composite)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_15": [
    {
      "id": "BG_HOA_15_KP_1",
      "order": 1,
      "title": "Thế điện cực chuẩn $E^\\circ$ và Chiều phản ứng (CĐ 20)",
      "category": "khai_niem",
      "content": "- Giá trị $E^\\circ_{M^{n+}/M}$ càng **lớn**, tính oxi hóa của $M^{n+}$ càng **mạnh** và tính khử của $M$ càng **yếu**.\n- **Pin Galvani:** Tại **Anode (cực âm)** xảy ra quá trình **oxi hóa** ($M_1 \\to M_1^{n+} + ne$); tại **Cathode (cực dương)** xảy ra quá trình **khử** ($M_2^{m+} + me \\to M_2$). Sức điện động pin: $E^\\circ_{\\text{pin}} = E^\\circ_{\\text{cathode}} - E^\\circ_{\\text{anode}}$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/Galvanic_cell_labeled.svg/560px-Galvanic_cell_labeled.svg.png",
        "caption": "Sơ đồ cấu tạo pin điện hóa Galvani Zn-Cu với cầu muối",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Galvanic_cell_labeled.svg"
      }
    },
    {
      "id": "BG_HOA_15_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Quy tắc Alpha: Chất oxi hóa mạnh hơn phản ứng chất khử mạnh hơn → chất oxi hóa yếu hơn + chất khử yếu hơn",
        "Thế điện cực chuẩn của điện cực chuẩn H₂: E°(2H⁺/H₂) = 0,00 V",
        "Sức điện động chuẩn của pin Galvani: E°_pin = E°_cathode - E°_anode = E°(+) - E°(-)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_15_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 15: Thế điện cực chuẩn và Nguồn điện hóa học (Pin Galvani)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_16": [
    {
      "id": "BG_HOA_16_KP_1",
      "order": 1,
      "title": "Thứ tự điện phân dung dịch với điện cực trơ (CĐ 20)",
      "category": "khai_niem",
      "content": "- **Tại Cathode (cực âm - khử):** Các ion đứng sau $Al^{3+}$ bị khử trước nước theo thứ tự $Ag^+ > Fe^{3+} > Cu^{2+} > H^+ > Fe^{2+} > Zn^{2+} > H_2O$ (ion $K^+, Na^+, Ca^{2+}, Mg^{2+}, Al^{3+}$ **không** bị khử trong dung dịch).\n- **Tại Anode (cực dương - oxi hóa):** $S^{2-} > I^- > Br^- > Cl^- > H_2O$ (gốc $SO_4^{2-}, NO_3^-$ coi như không bị điện phân, nước bị oxi hóa tạo $O_2 + 4H^+$).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/Galvanic_cell_labeled.svg/560px-Galvanic_cell_labeled.svg.png",
        "caption": "Sơ đồ cấu tạo pin điện hóa Galvani Zn-Cu với cầu muối",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Galvanic_cell_labeled.svg"
      }
    },
    {
      "id": "BG_HOA_16_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Công thức Faraday: m = (A·I·t) / (n·F), với F = 96500 C/mol; số mol electron trao đổi n_e = (I·t)/F",
        "Cathode (-) ưu tiên khử cation có E° lớn hơn (sau H₂O mới khử nước); Anode (+) ưu tiên oxi hóa anion/cực tan"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_16_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 16: Điện phân dung dịch và Điện phân nóng chảy**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_17": [
    {
      "id": "BG_HOA_17_KP_1",
      "order": 1,
      "title": "Hệ thống hóa dạng bài Pin – Điện phân",
      "category": "khai_niem",
      "content": "- Kết hợp ắc quy chì, pin nhiên liệu hydro – oxygen ($E^\\circ = 1{,}23\\text{ V}$) và ứng dụng điện phân trong công nghiệp luyện nhôm ($Al_2O_3$ nóng chảy với cryolite) và tinh chế đồng.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/Galvanic_cell_labeled.svg/560px-Galvanic_cell_labeled.svg.png",
        "caption": "Sơ đồ cấu tạo pin điện hóa Galvani Zn-Cu với cầu muối",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Galvanic_cell_labeled.svg"
      }
    },
    {
      "id": "BG_HOA_17_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Tổng hợp tính E°_pin các cặp oxi hóa - khử và bài toán điện phân hỗn hợp CuSO₄ + NaCl"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_17_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 17: Ôn tập Chương V Pin điện & Điện phân**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_18": [
    {
      "id": "BG_HOA_18_KP_1",
      "order": 1,
      "title": "Liên kết & Tính chất vật lí kim loại (CĐ 21)",
      "category": "khai_niem",
      "content": "- Ba kiểu mạng tinh thể phổ biến: lập phương tâm khối ($Li, Na, K$), lập phương tâm diện ($Cu, Ag, Au, Al$) và lục phương ($Mg, Zn$).\n- Dẫn điện & dẫn nhiệt tốt nhất: $Ag > Cu > Au > Al > Fe$; Dẻo nhất: $Au$; Cứng nhất: $Cr$; Nhẹ nhất: $Li$; Nhiệt độ nóng chảy cao nhất: $W$; Thấp nhất: $Hg$ (lỏng).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Ester-general.svg/440px-Ester-general.svg.png",
        "caption": "Công thức cấu tạo tổng quát của nhóm chức Ester R-COO-R'",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ester-general.svg"
      }
    },
    {
      "id": "BG_HOA_18_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Liên kết kim loại là lực hút tĩnh điện giữa cation kim loại ở nút mạng và biển electron tự do",
        "4 tính chất vật lí chung của kim loại: Tính dẻo, Dẫn điện, Dẫn nhiệt, Ánh kim (do electron tự do gây ra)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_18_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 18: Cấu tạo và liên kết trong tinh thể kim loại**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_19": [
    {
      "id": "BG_HOA_19_KP_1",
      "order": 1,
      "title": "Tính chất hóa học chung của Kim loại (CĐ 21)",
      "category": "khai_niem",
      "content": "- Phản ứng với phi kim ($O_2, Cl_2, S$), tác dụng với nước (nhóm IA, Ca, Sr, Ba), tác dụng với dung dịch acid ($HCl, H_2SO_4$ loãng giải phóng $H_2$; lưu ý $Fe, Al, Cr$ thụ động trong $HNO_3$ đặc nguội và $H_2SO_4$ đặc nguội) và đẩy kim loại yếu hơn ra khỏi dung dịch muối.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Ester-general.svg/440px-Ester-general.svg.png",
        "caption": "Công thức cấu tạo tổng quát của nhóm chức Ester R-COO-R'",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ester-general.svg"
      }
    },
    {
      "id": "BG_HOA_19_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Tính chất hóa học đặc trưng của kim loại là TÍNH KHỬ: M → Mⁿ⁺ + n·e",
        "Bảo toàn electron: ∑(n_KL · hóa trị) = n_e nhường = n_e nhận = 2·n(H₂)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_19_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 19: Tính chất hóa học của kim loại & Tác dụng với phi kim, acid, muối**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_20": [
    {
      "id": "BG_HOA_20_KP_1",
      "order": 1,
      "title": "Nguyên tắc điều chế & Tái chế kim loại (CĐ 21)",
      "category": "khai_niem",
      "content": "- Nguyên tắc chung là **khử ion kim loại** thành nguyên tử: $M^{n+} + ne \\to M$.\n- Quặng quan trọng cần nhớ: Quặng bauxite ($Al_2O_3\\cdot 2H_2O$), Hematite ($Fe_2O_3$), Magnetite ($Fe_3O_4$), Pyrite ($FeS_2$), Chalcopyrite ($CuFeS_2$).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Ester-general.svg/440px-Ester-general.svg.png",
        "caption": "Công thức cấu tạo tổng quát của nhóm chức Ester R-COO-R'",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ester-general.svg"
      }
    },
    {
      "id": "BG_HOA_20_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Điện phân nóng chảy: Tách kim loại hoạt động mạnh (K, Na, Ca, Mg, Al)",
        "Nhiệt luyện (khử bằng CO, C, H₂, Al): Tách kim loại trung bình – yếu (Zn, Fe, Sn, Pb, Cu)",
        "Thủy luyện: Dùng dung dịch muối/acid hòa tan rồi dùng kim loại mạnh hơn đẩy ra (Cu, Ag, Au)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_20_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 20: Kim loại trong tự nhiên và Phương pháp tách kim loại**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_21": [
    {
      "id": "BG_HOA_21_KP_1",
      "order": 1,
      "title": "Cấu tạo và Tính chất của Hợp kim (CĐ 21)",
      "category": "khai_niem",
      "content": "- Hợp kim là vật liệu kim loại chứa ít nhất một nguyên tố kim loại cơ bản và một số nguyên tố khác. Nhiệt độ nóng chảy của hợp kim thường thấp hơn kim loại thành phần, độ cứng cao hơn nhưng dẫn điện – dẫn nhiệt kém hơn kim loại nguyên chất.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Ester-general.svg/440px-Ester-general.svg.png",
        "caption": "Công thức cấu tạo tổng quát của nhóm chức Ester R-COO-R'",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ester-general.svg"
      }
    },
    {
      "id": "BG_HOA_21_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Gang (2–5% C) cứng giòn; Thép (0,01–2% C) bền dẻo; Thép không gỉ inox (chứa Cr, Ni)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_21_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 21: Hợp kim và Ứng dụng thực tiễn**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_22": [
    {
      "id": "BG_HOA_22_KP_1",
      "order": 1,
      "title": "Phân biệt Ăn mòn Hóa học & Ăn mòn Điện hóa (CĐ 21)",
      "category": "khai_niem",
      "content": "- **Ăn mòn điện hóa** luôn phát sinh dòng điện và kim loại có **tính khử mạnh hơn** đóng vai trò anode bị ăn mòn.\n- **Bảo vệ chống ăn mòn:** Phủ bề mặt (sơn, mạ kẽm/thiếc) hoặc dùng **phương pháp điện hóa (điện cực hi sinh)** — gắn tấm $Zn$ vào vỏ tàu thép ngâm trong nước biển để $Zn$ bị ăn mòn thay cho $Fe$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Ester-general.svg/440px-Ester-general.svg.png",
        "caption": "Công thức cấu tạo tổng quát của nhóm chức Ester R-COO-R'",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ester-general.svg"
      }
    },
    {
      "id": "BG_HOA_22_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Điều kiện ăn mòn điện hóa: 2 điện cực khác bản chất, tiếp xúc nhau (trực tiếp hoặc qua dây dẫn), cùng nhúng trong dung dịch chất điện li",
        "Tại cực âm (kim loại mạnh hơn): Bị oxi hóa (bị ăn mòn); Cực dương: Không bị ăn mòn"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_22_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 22: Sự ăn mòn kim loại & Phương pháp bảo vệ**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_24": [
    {
      "id": "BG_HOA_24_KP_1",
      "order": 1,
      "title": "Kim loại kiềm và Hợp chất quan trọng (CĐ 22)",
      "category": "khai_niem",
      "content": "- Kim loại kiềm nhẹ, mềm, nhiệt độ nóng chảy thấp, hoạt động hóa học mạnh nhất tăng dần từ $Li \\to Cs$, bảo quản ngâm trong **dầu hỏa**.\n- Hợp chất quan trọng: **Sodium hydroxide ($NaOH$)** sản xuất bằng điện phân dung dịch $NaCl$ có màng ngăn; **Baking soda ($NaHCO_3$)** lưỡng tính, dễ bị nhiệt phân; **Soda ($Na_2CO_3$)** làm mềm nước cứng và sản xuất thủy tinh.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Ester-general.svg/440px-Ester-general.svg.png",
        "caption": "Công thức cấu tạo tổng quát của nhóm chức Ester R-COO-R'",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ester-general.svg"
      }
    },
    {
      "id": "BG_HOA_24_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Cấu hình e lớp ngoài cùng: ns¹ (Li, Na, K, Rb, Cs); số oxi hóa duy nhất +1",
        "Quy trình Solvay tổng hợp Na₂CO₃/NaHCO₃ từ NaCl, NH₃, CO₂",
        "Màu ngọn lửa đặc trưng: Li⁺ (đỏ tía), Na⁺ (vàng), K⁺ (tím hoa cà)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_24_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 24: Nguyên tố nhóm IA (Kim loại kiềm & Hợp chất)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_25": [
    {
      "id": "BG_HOA_25_KP_1",
      "order": 1,
      "title": "Kim loại kiềm thổ và Vấn đề Nước cứng (CĐ 22)",
      "category": "khai_niem",
      "content": "- Độ tan các hydroxide tăng dần từ $Be(OH)_2 \\to Ba(OH)_2$; độ tan muối sulfate lại **giảm dần** ($BaSO_4$ kết tủa trắng rất ít tan).\n- **Nước cứng:** Gây đóng cặn nồi hơi, tốn xà phòng. Nước cứng tạm thời khử bằng cách **đun sôi** ($Ca(HCO_3)_2 \\xrightarrow{t^\\circ} CaCO_3\\downarrow + CO_2 + H_2O$) hoặc dùng vừa đủ $Ca(OH)_2$ / $Na_2CO_3$.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Ester-general.svg/440px-Ester-general.svg.png",
        "caption": "Công thức cấu tạo tổng quát của nhóm chức Ester R-COO-R'",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ester-general.svg"
      }
    },
    {
      "id": "BG_HOA_25_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Cấu hình ns² (Be, Mg, Ca, Sr, Ba); màu ngọn lửa Ca²⁺ (đỏ cam), Ba²⁺ (lục vàng)",
        "Nước cứng: Chứa nhiều Ca²⁺, Mg²⁺; tạm thời chứa HCO₃⁻ (đun sôi mất); vĩnh cửu chứa Cl⁻, SO₄²⁻",
        "Làm mềm vĩnh cửu & toàn phần: Dùng Na₂CO₃ hoặc Na₃PO₄ hoặc nhựa trao đổi ion"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_25_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 25: Nguyên tố nhóm IIA (Kim loại kiềm thổ & Nước cứng)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_27": [
    {
      "id": "BG_HOA_27_KP_1",
      "order": 1,
      "title": "Nguyên tố chuyển tiếp 3d (Sc đến Cu) (CĐ 23)",
      "category": "khai_niem",
      "content": "- Có bán kính nguyên tử nhỏ, khối lượng riêng và nhiệt độ nóng chảy cao hơn kim loại nhóm A cùng chu kì.\n- Dung dịch chứa ion chuyển tiếp thể hiện màu sắc đa dạng do phân lớp $d$ chưa bão hòa; nhiều kim loại ($Fe, Ni, Pt$) làm xúc tác hiệu quả trong công nghiệp.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Ester-general.svg/440px-Ester-general.svg.png",
        "caption": "Công thức cấu tạo tổng quát của nhóm chức Ester R-COO-R'",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ester-general.svg"
      }
    },
    {
      "id": "BG_HOA_27_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Cấu hình dãy 3d từ Sc (3d¹4s²) đến Cu (3d¹⁰4s¹); có nhiều trạng thái oxi hóa (+2, +3, ..., +7)",
        "Ion chuyển tiếp thường có màu sắc đặc trưng: Fe²⁺ (lục nhạt), Fe³⁺ (vàng nâu), Cu²⁺ (xanh lam), MnO₄⁻ (tím)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_27_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 27: Đại cương về Kim loại chuyển tiếp dãy thứ nhất**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_28": [
    {
      "id": "BG_HOA_28_KP_1",
      "order": 1,
      "title": "Liên kết và Hình học Phức chất (CĐ 23)",
      "category": "khai_niem",
      "content": "- **Nguyên tử trung tâm ($M^{n+}$):** Kim loại chuyển tiếp có orbital trống nhận cặp electron từ **phối tử** ($H_2O, NH_3, OH^-, Cl^-, CN^-$).\n- Liên kết hình thành giữa nguyên tử trung tâm và phối tử là **liên kết cho – nhận (liên kết phối trí)**.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Ester-general.svg/440px-Ester-general.svg.png",
        "caption": "Công thức cấu tạo tổng quát của nhóm chức Ester R-COO-R'",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ester-general.svg"
      }
    },
    {
      "id": "BG_HOA_28_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Cấu tạo phức chất: [Nguyên tử trung tâm + các phối tử (ligand) liên kết cho - nhận]",
        "Số phối trí phổ biến: 2 (thẳng [Ag(NH₃)₂]⁺), 4 (tứ diện/vuông phẳng [CuCl₄]²⁻), 6 (bát diện [Fe(H₂O)₆]³⁺)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_28_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 28: Sơ lược về Phức chất — Nguyên tử trung tâm & Phối tử**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_HOA_29": [
    {
      "id": "BG_HOA_29_KP_1",
      "order": 1,
      "title": "Phản ứng trao đổi phối tử & Vai trò sinh học (CĐ 23)",
      "category": "khai_niem",
      "content": "- Trong y sinh học: **Hemoglobin** là phức chất của ion $Fe^{2+}$ vận chuyển khí $O_2$; **Chlorophyll** là phức của $Mg^{2+}$ giúp quang hợp; thuốc điều trị ung thư **Cisplatin** $[Pt(NH_3)_2Cl_2]$ là phức vuông phẳng.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/7/70/Ester-general.svg/440px-Ester-general.svg.png",
        "caption": "Công thức cấu tạo tổng quát của nhóm chức Ester R-COO-R'",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Ester-general.svg"
      }
    },
    {
      "id": "BG_HOA_29_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Phản ứng thế phối tử: [Cu(H₂O)₆]²⁺ (xanh lam nhạt) + 4NH₃ → [Cu(NH₃)₄(H₂O)₂]²⁺ (xanh thẫm) + 4H₂O"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_HOA_29_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 29: Tính chất và Ứng dụng của Phức chất**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_PT_01": [
    {
      "id": "BG_SINH_PT_01_KP_1",
      "order": 1,
      "title": "Cấu trúc DNA và Nucleotide (TCK - Bài 1)",
      "category": "khai_niem",
      "content": "- DNA cấu tạo theo nguyên tắc đa phân gồm 4 loại đơn phân $A, T, G, C$. Mỗi nucleotide gồm đường deoxyribose ($C_5H_{10}O_4$), nhóm phosphate và nitrogenous base.\n- Hai mạch polynucleotide xoắn kép song song **ngược chiều nhau** ($3'\\to 5'$ và $5'\\to 3'$).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_PT_01_KP_2",
      "order": 2,
      "title": "Cơ chế Tái bản DNA (Nhân đôi)",
      "category": "phuong_phap",
      "content": "- Xảy ra ở **kì trung gian (pha S)** theo nguyên tắc **bổ sung** và **bán bảo toàn**:\n  - Enzyme *Helicase* tháo xoắn; *RNA polymerase* tổng hợp đoạn mồi $3'-OH$.\n  - Enzyme ***DNA polymerase* chỉ tổng hợp mạch mới theo chiều $5' \\to 3'$** nên mạch $3' \\to 5'$ tổng hợp liên tục, mạch $5' \\to 3'$ tổng hợp gián đoạn từng đoạn **Okazaki**, sau đó enzyme ***Ligase*** nối lại.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_SINH_PT_01_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Nguyên tắc bổ sung DNA: A liên kết T (2 H), G liên kết C (3 H) ⟹ A = T, G = C",
        "Chiều dài DNA: L = (N/2)·3,4 Å; Khối lượng: M = N·300 amu",
        "Số DNA con sau k lần tái bản: 2^k (nguyên tắc bán bảo toàn & bổ sung)"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_SINH_PT_01_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 1: DNA và Cơ chế tái bản DNA**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_SINH_PT_02": [
    {
      "id": "BG_SINH_PT_02_KP_1",
      "order": 1,
      "title": "Cấu trúc Gene & Mã di truyền (TCK - Bài 2)",
      "category": "khai_niem",
      "content": "- Một gene cấu trúc gồm 3 vùng: Vùng điều hòa (mang Promoter), Vùng mã hóa, Vùng kết thúc. Sinh vật nhân thực có gene **phân mảnh** (chứa exon và intron xen kẽ).\n- **Mã di truyền** là mã bộ ba, đọc liên tục không gối lên nhau, có tính **phổ biến** (dùng chung cho sinh giới), **đặc hiệu** (1 bộ ba chỉ mã hóa 1 amino acid) và **thoái hóa** (nhiều bộ ba cùng mã hóa 1 amino acid).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_PT_02_KP_2",
      "order": 2,
      "title": "Phiên mã & Dịch mã (Tổng hợp Protein)",
      "category": "phuong_phap",
      "content": "- **Phiên mã:** Tạo mRNA, tRNA, rRNA trên mạch khuôn $3'\\to 5'$ của gene.\n- **Dịch mã:** Diễn ra tại ribosome theo nguyên tắc bổ sung giữa codon trên mRNA và anticodon trên tRNA; nhiều ribosome cùng trượt trên một mRNA tạo **polyribosome** tăng năng suất tổng hợp protein.",
      "videoTimestampSec": 225
    },
    {
      "id": "BG_SINH_PT_02_KP_3",
      "order": 3,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Phiên mã (RNA polymerase, chiều 5'→3'): A_gốc→U, T_gốc→A, G_gốc→C, C_gốc→G",
        "Mã di truyền có 64 bộ ba: 1 bộ ba mở đầu AUG (Met ở nhân thực), 3 bộ ba kết thúc (UAA, UAG, UGA)",
        "Số amino acid chuỗi polypeptide hoàn chỉnh: N/(6) - 2 = rN/3 - 2"
      ],
      "videoTimestampSec": 480
    },
    {
      "id": "BG_SINH_PT_02_KP_4",
      "order": 4,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 2: Gene, Hệ gene, Phiên mã và Dịch mã**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 680
    }
  ],
  "BG_SINH_PT_03": [
    {
      "id": "BG_SINH_PT_03_KP_1",
      "order": 1,
      "title": "Cơ chế Điều hòa Operon Lac ở vi khuẩn E. coli (TCK - Bài 3)",
      "category": "khai_niem",
      "content": "- **Khi môi trường KHÔNG có lactose:** Protein ức chế (do gen *LacI* tạo ra) bám chặt vào **vùng vận hành $O$**, ngăn cản *RNA polymerase* phiên mã $\\Rightarrow$ các gene $Z, Y, A$ **không hoạt động**.\n- **Khi môi trường CÓ lactose:** Đồng phân **allolactose** liên kết làm biến đổi cấu hình không gian protein ức chế khiến nó tách khỏi vùng $O$ $\\Rightarrow$ *RNA polymerase* phiên mã nhóm gene $Z, Y, A$ tạo enzyme phân giải lactose.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_PT_03_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Cấu tạo Operon Lac (E. coli): P (Promoter) - O (Operator) - Z, Y, A (nhóm gene cấu trúc)",
        "Gene điều hòa LacI (nằm ngoài operon) tổng hợp protein ức chế gắn vào vùng O khi KHÔNG có lactose"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_PT_03_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 3: Điều hòa biểu hiện Gene (Mô hình Operon Lac)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_PT_04": [
    {
      "id": "BG_SINH_PT_04_KP_1",
      "order": 1,
      "title": "Các dạng Đột biến điểm và Ý nghĩa (TCK - Bài 4)",
      "category": "khai_niem",
      "content": "- **Thay thế 1 cặp nu:** Có thể tạo đột biến đồng nghĩa (không đổi amino acid), sai nghĩa (đổi 1 amino acid) hoặc vô nghĩa (tạo bộ ba kết thúc sớm).\n- **Thêm hoặc mất 1 cặp nu:** Gây **dịch khung** đọc mã từ vị trí đột biến trở về sau nên thường làm thay đổi nhiều amino acid nhất. Đột biến gene là **nguyên liệu sơ cấp** cho tiến hóa.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_PT_04_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Đột biến điểm: Thay thế, Thêm hoặc Mất 1 cặp nucleotide",
        "Hóa chất 5-BU gây đột biến thay thế cặp A–T bằng G–C qua 3 lần tái bản"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_PT_04_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 4: Đột biến Gene (Cơ chế & Hậu quả)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_PT_05": [
    {
      "id": "BG_SINH_PT_05_KP_1",
      "order": 1,
      "title": "Quy trình Tạo DNA tái tổ hợp (TCK - Bài 11)",
      "category": "khai_niem",
      "content": "1. Tách DNA cho (chứa gene cần chuyển) và tách thể truyền (**plasmid** hoặc virus).\n2. Cắt cả hai bằng **cùng một loại enzyme cắt giới hạn Restrictase** tạo đầu dính bổ sung, sau đó nối lại bằng enzyme **Ligase**.\n3. Chuyển DNA tái tổ hợp vào tế bào nhận (*E. coli*, nấm men), phân lập dòng tế bào biểu hiện sản phẩm (như sản xuất insulin người, hormone sinh trưởng GH).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_PT_05_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Công nghệ DNA tái tổ hợp cần 2 loại enzyme chủ chốt: Enzyme cắt giới hạn Restrictase và Enzyme nối Ligase"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_PT_05_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 5: Công nghệ Di truyền & DNA tái tổ hợp**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_DT_01": [
    {
      "id": "BG_SINH_DT_01_KP_1",
      "order": 1,
      "title": "Cấu trúc và Vai trò của Nhiễm sắc thể (TCK - Bài 5)",
      "category": "khai_niem",
      "content": "- Ở tế bào nhân thực, các phân tử DNA liên kết với protein histone cuộn xoắn nhiều bậc giúp xếp gọn thông tin di truyền dài hàng mét vào nhân tế bào kích thước vài micromet và điều hòa đóng/mở gene.\n- Bộ NST lưỡng bội ($2n$) tồn tại thành từng cặp tương đồng chứa hai allele giống hoặc khác nhau tại mỗi locus.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/17/Punnett_square_mendel_flowers.svg/440px-Punnett_square_mendel_flowers.svg.png",
        "caption": "Sơ đồ lai Punnett minh họa quy luật phân li của Mendel (tỉ lệ 3:1)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Punnett_square_mendel_flowers.svg"
      }
    },
    {
      "id": "BG_SINH_DT_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Đơn vị cấu trúc NST (sinh vật nhân thực): Nucleosome gồm lõi 8 phân tử histone + ~146 cặp nu DNA quấn 1¾ vòng",
        "Trình tự cuộn xoắn: DNA (2 nm) → Sợi cơ bản (10–11 nm) → Sợi nhiễm sắc (30 nm) → Vùng xếp cuộn (300 nm) → Chromatid (700 nm)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_DT_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 7: Cấu trúc siêu hiển vi & Chức năng Nhiễm sắc thể**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_DT_02": [
    {
      "id": "BG_SINH_DT_02_KP_1",
      "order": 1,
      "title": "Quy luật Phân li và Phân li độc lập (TCK - Bài 7)",
      "category": "khai_niem",
      "content": "- **Quy luật phân li:** Mỗi tính trạng do một cặp allele quy định; khi giảm phân, các allele phân li đồng đều về các giao tử (nên $Aa$ tạo $50\\% A : 50\\% a$).\n- **Quy luật phân li độc lập:** Các cặp allele nằm trên các cặp NST tương đồng khác nhau phân li độc lập trong giảm phân tạo giao tử $\\Rightarrow$ tỷ lệ mỗi kiểu hình chung bằng **tích xác suất các tính trạng thành phần**.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/17/Punnett_square_mendel_flowers.svg/440px-Punnett_square_mendel_flowers.svg.png",
        "caption": "Sơ đồ lai Punnett minh họa quy luật phân li của Mendel (tỉ lệ 3:1)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Punnett_square_mendel_flowers.svg"
      }
    },
    {
      "id": "BG_SINH_DT_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Phân li (1 cặp tính trạng): F₁ dị hợp Aa tự thụ phấn → KG: 1AA : 2Aa : 1aa; KH: 3 trội : 1 lặn",
        "Phân li độc lập (n cặp gene dị hợp): Số loại giao tử = 2ⁿ; Số kiểu gene F₂ = 3ⁿ; Số kiểu hình F₂ = 2ⁿ (trội hoàn toàn)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_DT_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 8: Học thuyết Di truyền của Mendel (Phân li & Phân li độc lập)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_DT_03": [
    {
      "id": "BG_SINH_DT_03_KP_1",
      "order": 1,
      "title": "Trội không hoàn toàn, Đồng trội và Tương tác nhiều gene (TCK - Bài 7)",
      "category": "khai_niem",
      "content": "- **Đồng trội:** Nhóm máu $ABO$ có 3 allele $I^A = I^B > I^O$, kiểu gene $I^A I^B$ biểu hiện nhóm máu $AB$.\n- **Tương tác gene (không allele):** Thực chất là tương tác giữa **sản phẩm protein/enzyme của các gene** trong cùng con đường chuyển hóa hoặc cùng quy định 1 tính trạng.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/17/Punnett_square_mendel_flowers.svg/440px-Punnett_square_mendel_flowers.svg.png",
        "caption": "Sơ đồ lai Punnett minh họa quy luật phân li của Mendel (tỉ lệ 3:1)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Punnett_square_mendel_flowers.svg"
      }
    },
    {
      "id": "BG_SINH_DT_03_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Trội không hoàn toàn: Aa có kiểu hình trung gian → tỷ lệ kiểu hình trùng tỷ lệ kiểu gene (1:2:1)",
        "Tương tác bổ sung: A-B- (9) : A-bb (3) : aaB- (3) : aabb (1) ⟹ các biến dạng 9:7, 9:6:1, 9:3:3:1"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_DT_03_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 9: Mở rộng học thuyết Mendel (Trội không hoàn toàn & Tương tác gene)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_DT_04": [
    {
      "id": "BG_SINH_DT_04_KP_1",
      "order": 1,
      "title": "Cơ chế xác định giới tính và Di truyền liên kết với giới tính (TCK - Bài 8)",
      "category": "khai_niem",
      "content": "- Gene nằm trên đoạn **không tương đồng của NST X** biểu hiện **di truyền chéo** (ví dụ bệnh mù màu đỏ-lục, máu khó đông ở người: nam chỉ cần 1 allele lặn $X^aY$ đã biểu hiện bệnh).\n- Gene nằm trên đoạn **không tương đồng của NST Y** truyền thẳng 100% theo dòng bố (ví dụ tật dính ngón tay 2-3).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/17/Punnett_square_mendel_flowers.svg/440px-Punnett_square_mendel_flowers.svg.png",
        "caption": "Sơ đồ lai Punnett minh họa quy luật phân li của Mendel (tỉ lệ 3:1)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Punnett_square_mendel_flowers.svg"
      }
    },
    {
      "id": "BG_SINH_DT_04_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Di truyền chéo (gene lặn trên X ở vùng không tương đồng Xᵃ): Ông ngoại → Mẹ mang gene (XᴬXᵃ) → Cháu trai (XᵃY)",
        "Ở người, chim, thú XX/XY hay ZZ/ZW tùy loài"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_DT_04_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 10: Di truyền Giới tính & Di truyền Liên kết Giới tính**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_DT_05": [
    {
      "id": "BG_SINH_DT_05_KP_1",
      "order": 1,
      "title": "Liên kết Gene và Hoán vị Gene (TCK - Bài 8)",
      "category": "khai_niem",
      "content": "- **Liên kết gene** hạn chế biến dị tổ hợp, đảm bảo di truyền bền vững các nhóm tính trạng tốt cùng nằm trên 1 NST.\n- **Hoán vị gene** xảy ra do **trao đổi chéo** giữa 2 chromatid khác nguồn gốc trong cặp NST kép tương đồng ở kì đầu giảm phân I; tần số hoán vị $f$ tỉ lệ thuận với khoảng cách giữa 2 gene (dùng lập bản đồ di truyền $1\\% = 1\\text{ cM}$).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/17/Punnett_square_mendel_flowers.svg/440px-Punnett_square_mendel_flowers.svg.png",
        "caption": "Sơ đồ lai Punnett minh họa quy luật phân li của Mendel (tỉ lệ 3:1)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Punnett_square_mendel_flowers.svg"
      }
    },
    {
      "id": "BG_SINH_DT_05_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Liên kết hoàn toàn (AB/ab không hoán vị): chỉ cho 2 loại giao tử bằng nhau 0,5 AB : 0,5 ab",
        "Hoán vị gene tần số f (0 < f ≤ 50%): Giao tử hoán vị mỗi loại = f/2; Giao tử liên kết mỗi loại = (1 - f)/2"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_DT_05_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 11: Liên kết Gene và Hoán vị Gene (Morgan)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_DT_06": [
    {
      "id": "BG_SINH_DT_06_KP_1",
      "order": 1,
      "title": "Đột biến Cấu trúc & Số lượng NST (TCK - Bài 6)",
      "category": "khai_niem",
      "content": "- **Mất đoạn** thường gây chết hoặc giảm sức sống (ví dụ mất đoạn vai ngắn NST số 5 gây hội chứng tiếng mèo kêu).\n- **Lặp đoạn** tăng cường/giảm biểu hiện tính trạng (enzyme amylase ở đại mạch).\n- **Lệch bội & Đa bội:** Phát sinh do các cặp NST không phân li trong nguyên phân hoặc giảm phân (có thể gây tạo đa bội nhân tạo bằng **Colchicine** ức chế thoi phân bào).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/17/Punnett_square_mendel_flowers.svg/440px-Punnett_square_mendel_flowers.svg.png",
        "caption": "Sơ đồ lai Punnett minh họa quy luật phân li của Mendel (tỉ lệ 3:1)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Punnett_square_mendel_flowers.svg"
      }
    },
    {
      "id": "BG_SINH_DT_06_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "4 dạng cấu trúc NST: Mất đoạn, Lặp đoạn, Đảo đoạn, Chuyển đoạn",
        "Lệch bội (thêm/mất 1 hoặc vài NST): Thể một (2n-1), Thể ba (2n+1 - Hội chứng Down 3 NST 21)",
        "Đa bội: Tự đa bội lẻ (3n, 5n) bất thụ tạo quả không hạt; Tự đa bội chẵn (4n, 6n) sinh trưởng khỏe"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_DT_06_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 12: Đột biến Nhiễm sắc thể (Cấu trúc & Số lượng)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_DT_07": [
    {
      "id": "BG_SINH_DT_07_KP_1",
      "order": 1,
      "title": "Phương pháp nghiên cứu Di truyền người (TCK - Bài 14)",
      "category": "khai_niem",
      "content": "- Sử dụng phả hệ xác định quy luật di truyền (trội/lặn, NST thường/giới tính $X$).\n- **Tư vấn di truyền & Sàng lọc trước sinh:** Dùng chọc dò dịch ối hoặc sinh thiết tua nhau thai phân tích bộ NST và DNA phát hiện sớm hội chứng Down, bệnh phenylketonuria, thalassemia.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/17/Punnett_square_mendel_flowers.svg/440px-Punnett_square_mendel_flowers.svg.png",
        "caption": "Sơ đồ lai Punnett minh họa quy luật phân li của Mendel (tỉ lệ 3:1)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Punnett_square_mendel_flowers.svg"
      }
    },
    {
      "id": "BG_SINH_DT_07_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Phân tích phả hệ: Bố mẹ bình thường sinh con bệnh ⟹ Gene lặn; Bố mẹ bệnh sinh con bình thường ⟹ Gene trội",
        "Liệu pháp gene: Đưa gene lành thay thế/bù trừ gene bệnh vào cơ thể bệnh nhân"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_DT_07_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 13: Di truyền học Người và Di truyền Y học**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_DT_08": [
    {
      "id": "BG_SINH_DT_08_KP_1",
      "order": 1,
      "title": "Di truyền ngoài nhân (Correns trên cây hoa phấn) (TCK - Bài 9)",
      "category": "khai_niem",
      "content": "- Khi thụ tinh, hợp tử nhận chủ yếu **tế bào chất (chứa ti thể, lục lạp) từ giao tử cái (trứng)**, tinh trùng chỉ truyền nhân $\\Rightarrow$ tính trạng ngoài nhân luôn di truyền theo **dòng mẹ**.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/17/Punnett_square_mendel_flowers.svg/440px-Punnett_square_mendel_flowers.svg.png",
        "caption": "Sơ đồ lai Punnett minh họa quy luật phân li của Mendel (tỉ lệ 3:1)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Punnett_square_mendel_flowers.svg"
      }
    },
    {
      "id": "BG_SINH_DT_08_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Di truyền theo dòng mẹ: Kết quả phép lai thuận và nghịch khác nhau — đời con luôn giống mẹ",
        "Gene nằm trong ti thể và lục lạp (DNA trần dạng vòng, phân chia không đồng đều về tế bào con)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_DT_08_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 15: Di truyền Gene Ngoài Nhân (Tế bào chất)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_DT_09": [
    {
      "id": "BG_SINH_DT_09_KP_1",
      "order": 1,
      "title": "Tương tác Kiểu gene với Môi trường & Thành tựu chọn giống (TCK - Bài 10, 12)",
      "category": "khai_niem",
      "content": "- Bố mẹ không truyền cho con tính trạng có sẵn mà truyền một **kiểu gene quy định mức phản ứng**. Tính trạng số lượng (năng suất, cân nặng) có mức phản ứng rộng; tính trạng chất lượng thường có mức phản ứng hẹp.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/17/Punnett_square_mendel_flowers.svg/440px-Punnett_square_mendel_flowers.svg.png",
        "caption": "Sơ đồ lai Punnett minh họa quy luật phân li của Mendel (tỉ lệ 3:1)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Punnett_square_mendel_flowers.svg"
      }
    },
    {
      "id": "BG_SINH_DT_09_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Thường biến: Những biến đổi kiểu hình của cùng 1 kiểu gene trước các điều kiện môi trường khác nhau (không di truyền)",
        "Mức phản ứng: Tập hợp các kiểu hình có thể có của cùng 1 kiểu gene (do kiểu gene quy định)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_DT_09_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 16: Mối quan hệ Kiểu gene – Môi trường – Kiểu hình**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_DT_10": [
    {
      "id": "BG_SINH_DT_10_KP_1",
      "order": 1,
      "title": "Cấu trúc Di truyền Quần thể (TCK - Bài 13)",
      "category": "khai_niem",
      "content": "- **Quần thể tự thụ phấn / giao phối gần:** Tỉ lệ dị hợp tử $Aa$ giảm dần qua các thế hệ, tỉ lệ đồng hợp tăng lên (tần số allele **không đổi**), dễ xuất hiện thoái hóa giống do gene lặn có hại bộc lộ.\n- **Quần thể ngẫu phối:** Khi thỏa mãn điều kiện nghiệm đúng (kích thước lớn, ngẫu phối, không chọn lọc, không đột biến, không di nhập gene), quần thể đạt trạng thái cân bằng $p^2 AA + 2pq Aa + q^2 aa = 1$ ngay sau 1 thế hệ ngẫu phối.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/1/17/Punnett_square_mendel_flowers.svg/440px-Punnett_square_mendel_flowers.svg.png",
        "caption": "Sơ đồ lai Punnett minh họa quy luật phân li của Mendel (tỉ lệ 3:1)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Punnett_square_mendel_flowers.svg"
      }
    },
    {
      "id": "BG_SINH_DT_10_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Tần số allele: p(A) + q(a) = 1; p(A) = P(AA) + H(Aa)/2",
        "Quần thể ngẫu phối cân bằng (Hardy-Weinberg): p²(AA) + 2pq(Aa) + q²(aa) = 1",
        "Tự thụ phấn qua n thế hệ từ 100% Aa: H_n = (1/2)ⁿ; D_n = R_n = [1 - (1/2)ⁿ]/2"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_DT_10_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 18: Di truyền học Quần thể & Định luật Hardy–Weinberg**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_TB_01": [
    {
      "id": "BG_SINH_TB_01_KP_1",
      "order": 1,
      "title": "Nguyên lí Tách chiết DNA",
      "category": "khai_niem",
      "content": "- Nước cốt dứa (chứa enzyme protease *bromelain*) giúp phân giải protein histone giải phóng sợi DNA sạch, sau đó thêm cồn lạnh để làm tủa sợi DNA trắng đục ở lớp phân cách.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_TB_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Nghiền phá vỡ thành/màng tế bào → Dùng nước rửa chén/detergent phá màng lipid → Kết tủa DNA bằng cồn ethanol lạnh"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_TB_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 6: Thực hành Tách chiết DNA từ tế bào**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_TB_02": [
    {
      "id": "BG_SINH_TB_02_KP_1",
      "order": 1,
      "title": "Kĩ năng Nhận diện Bộ NST dưới kính hiển vi",
      "category": "khai_niem",
      "content": "- Chọn các tế bào đang ở **kì giữa** (khi NST đóng xoắn cực đại, rõ hình thái nhất) để đếm số lượng và phát hiện bất thường cấu trúc NST.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_TB_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Tiêu bản NST hành tây/châu chấu: Phân biệt dạng mất đoạn, lặp đoạn và bộ NST thể ba/đa bội"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_TB_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 14: Thực hành Quan sát Đột biến Nhiễm sắc thể**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_TB_03": [
    {
      "id": "BG_SINH_TB_03_KP_1",
      "order": 1,
      "title": "Kiểm chứng Mức phản ứng và Thường biến",
      "category": "khai_niem",
      "content": "- Phân tích năng suất, chiều cao lá/thân trên cùng giống cây vô tính khi thay đổi mật độ gieo trồng hoặc phân bón để rút ra kết luận mức phản ứng.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_TB_03_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Cùng một dòng cây đồng nhất về kiểu gene trồng ở các chế độ ánh sáng/dinh dưỡng khác nhau cho kiểu hình khác nhau"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_TB_03_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 17: Thực hành Thí nghiệm Thường biến ở cây trồng**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_TH_01": [
    {
      "id": "BG_SINH_TH_01_KP_1",
      "order": 1,
      "title": "Bằng chứng Trực tiếp & Gián tiếp (TCK - Bài 15)",
      "category": "khai_niem",
      "content": "- **Hóa thạch:** Là bằng chứng **trực tiếp** duy nhất giúp xác định tuổi và lịch sử xuất hiện các loài sinh vật cổ.\n- **Giải phẫu so sánh:** Cơ quan tương đồng (tay người – cánh dơi – vây cá voi) chứng minh nguồn gốc chung; cơ quan thoái hóa (ruột thừa, xương cụt) giúp truy tìm dấu vết tổ tiên.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_TH_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Cơ quan tương đồng (cùng nguồn gốc, khác chức năng) → Tiến hóa phân li",
        "Cơ quan tương tự (khác nguồn gốc, cùng chức năng) → Tiến hóa đồng quy",
        "Bằng chứng sinh học phân tử: Dùng chung mã di truyền, cấu tạo DNA và trình tự protein"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_TH_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 19: Các Bằng chứng Tiến hóa**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_TH_02": [
    {
      "id": "BG_SINH_TH_02_KP_1",
      "order": 1,
      "title": "Học thuyết Tiến hóa Charles Darwin (TCK - Bài 16)",
      "category": "khai_niem",
      "content": "- Darwin phát hiện biến dị cá thể là nguồn nguyên liệu chọn lọc tự nhiên, giải thích sự thích nghi và nguồn gốc chung các loài, song hạn chế ở thời đại của ông là **chưa biết cơ chế phát sinh và di truyền biến dị**.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_TH_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Động lực chọn lọc tự nhiên: Đấu tranh sinh tồn; Kết quả: Sống sót của các dạng thích nghi nhất + phân li tính trạng"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_TH_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 20: Học thuyết Darwin về Chọn lọc tự nhiên & Hình thành loài**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_TH_03": [
    {
      "id": "BG_SINH_TH_03_KP_1",
      "order": 1,
      "title": "Các Nhân tố Tiến hóa & Cơ chế Hình thành loài (TCK - Bài 16-17)",
      "category": "khai_niem",
      "content": "- **Chọn lọc tự nhiên:** Quy định chiều hướng tiến hóa, làm thay đổi tần số allele **có hướng**, tác động trực tiếp lên kiểu hình qua đó gián tiếp chọn lọc kiểu gene.\n- **Phiêu bạt di truyền (yếu tố ngẫu nhiên):** Thay đổi tần số allele đột ngột vô hướng, thậm chí loại bỏ cả allele có lợi, tác động mạnh ở quần thể kích thước nhỏ.\n- **Cách li sinh sản** (trước hợp tử & sau hợp tử) là dấu hiệu chốt kết thúc quá trình hình thành loài mới.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_TH_03_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Tiến hóa nhỏ: Làm biến đổi tần số allele & thành phần kiểu gene quần thể → hình thành loài mới",
        "5 Nhân tố tiến hóa: Đột biến, Di nhập gene, Chọn lọc tự nhiên, Phiêu bạt di truyền (Yếu tố ngẫu nhiên), Giao phối không ngẫu nhiên"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_TH_03_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 21: Học thuyết Tiến hóa Tổng hợp Hiện đại**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_TH_04": [
    {
      "id": "BG_SINH_TH_04_KP_1",
      "order": 1,
      "title": "Phát sinh Sự sống và Loài người (TCK - Bài 17)",
      "category": "khai_niem",
      "content": "- Quá trình phát sinh sự sống qua 3 giai đoạn: **Tiến hóa hóa học** (chất vô cơ $\\to$ hợp chất hữu cơ đơn phân, đại phân tử), **Tiến hóa tiền sinh học** (giọt coacervate/tế bào sơ khai) và **Tiến hóa sinh học**.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_TH_04_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Tiến hóa lớn hình thành các đơn vị phân loại trên loài (chi, họ, bộ, lớp, ngành, giới) thông qua cây phát sinh chủng loại"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_TH_04_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 22: Tiến hóa lớn & Quá trình phát sinh chủng loại**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_ST_01": [
    {
      "id": "BG_SINH_ST_01_KP_1",
      "order": 1,
      "title": "Nhân tố Sinh thái & Quy luật Sinh thái (TCK - Bài 18)",
      "category": "khai_niem",
      "content": "- Phân biệt **Nhân tố vô sinh** (ánh sáng, nhiệt độ, độ ẩm...) và **Nhân tố hữu sinh** (sinh vật cùng loài, khác loài và con người).\n- Động vật **hằng nhiệt** vùng lạnh thường có kích thước cơ thể lớn hơn và bộ phận nhô ra (tai, đuôi) nhỏ hơn loài tương ứng ở vùng nóng để giảm tỉ số $S/V$, hạn chế tỏa nhiệt (quy tắc Bergmann & Allen).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_ST_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Giới hạn sinh thái: Khoảng giá trị nhân tố sinh thái mà sinh vật tồn tại & phát triển ổn định (vùng cực thuận + vùng chống chịu)",
        "Quy luật tác động: Tác động đồng thời tổng hợp, không đồng đều và tác động qua lại giữa sinh vật với môi trường"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_ST_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 23: Môi trường sống & Các Nhân tố Sinh thái**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_ST_02": [
    {
      "id": "BG_SINH_ST_02_KP_1",
      "order": 1,
      "title": "Đặc trưng & Tăng trưởng Quần thể",
      "category": "khai_niem",
      "content": "- **Phân bố theo nhóm:** Phổ biến nhất trong tự nhiên khi điều kiện sống không đều. **Phân bố đồng đều:** Giảm cạnh tranh gay gắt (cây thông rừng, chim hải âu làm tổ).\n- Trong điều kiện giới hạn môi trường, quần thể tăng trưởng theo **đường cong hình chữ $S$**.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_ST_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "6 đặc trưng cơ bản quần thể: Tỉ lệ giới tính, Nhóm tuổi, Sự phân bố (đồng đều, ngẫu nhiên, theo nhóm), Mật độ, Kích thước, Tăng trưởng",
        "Mối quan hệ hỗ trợ giúp quần thể tăng khả năng chống chọi; Cạnh tranh cùng loài giữ số lượng phù hợp sức chứa môi trường"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_ST_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 24: Sinh thái học Quần thể**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_ST_03": [
    {
      "id": "BG_SINH_ST_03_KP_1",
      "order": 1,
      "title": "Mối quan hệ Khác loài & Diễn thế Sinh thái",
      "category": "khai_niem",
      "content": "- Quan hệ hỗ trợ: **Cộng sinh** ($+/+$ bắt buộc), **Hợp tác** ($+/+$ không bắt buộc), **Hội sinh** ($+/0$).\n- Quan hệ đối kháng: Cạnh tranh ($-/-$), Kí sinh, Ức chế – cảm nhiễm, Sinh vật ăn sinh vật.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_ST_03_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Ổ sinh thái: Không gian sinh thái mà mọi nhân tố đều nằm trong giới hạn cho phép loài tồn tại lâu dài",
        "Diễn thế nguyên sinh (từ môi trường trống trơn → quần xã đỉnh cực); Diễn thế thứ sinh (từ quần xã từng tồn tại bị suy thoái)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_ST_03_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 26: Quần xã Sinh vật & Diễn thế Sinh thái**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_ST_04": [
    {
      "id": "BG_SINH_ST_04_KP_1",
      "order": 1,
      "title": "Chuỗi thức ăn & Lưới thức ăn",
      "category": "khai_niem",
      "content": "- Chuỗi thức ăn mở đầu bằng **sinh vật tự dưỡng** (thực vật, tảo) hoặc mở đầu bằng **mùn bã hữu cơ** (giun đất, sinh vật phân giải).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_ST_04_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Thành phần Hệ sinh thái = Quần xã sinh vật (hữu sinh) + Sinh cảnh (vô sinh)",
        "3 nhóm sinh vật: Sinh vật sản xuất (tự dưỡng), Sinh vật tiêu thụ (bậc 1, 2...), Sinh vật phân giải (vi khuẩn, nấm)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_ST_04_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 28: Hệ sinh thái (Thành phần & Lưới thức ăn)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_ST_05": [
    {
      "id": "BG_SINH_ST_05_KP_1",
      "order": 1,
      "title": "Tháp sinh thái & Dòng năng lượng",
      "category": "khai_niem",
      "content": "- Năng lượng ánh sáng mặt trời được chuyển hóa qua quang hợp vào hệ sinh thái và **giảm dần qua mỗi bậc dinh dưỡng** (mỗi bước truyền chỉ đạt khoảng $10\\%$ năng lượng tích lũy bậc dưới), do đó chuỗi thức ăn ít khi vượt quá $4 - 6$ mắt xích.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_ST_05_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Hiệu suất sinh thái giữa hai bậc dinh dưỡng liên tiếp: H = (Năng lượng bậc sau / Năng lượng bậc trước)·100% (thường ~10%)",
        "Dòng năng lượng qua hệ sinh thái là dòng HỞ (thất thoát chủ yếu ~70% qua hô hấp, nhiệt), vật chất tuần hoàn KHÉP KÍN"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_ST_05_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 29: Trao đổi vật chất và Chuyển hóa Năng lượng trong Hệ sinh thái**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SINH_ST_06": [
    {
      "id": "BG_SINH_ST_06_KP_1",
      "order": 1,
      "title": "Bảo tồn Sinh quyển và Cân bằng Chu trình Sinh–Địa–Hóa",
      "category": "khai_niem",
      "content": "- Gia tăng nồng độ $CO_2, CH_4$ gây hiệu ứng nhà kính; lạm dụng phân đạm hóa học gây phú dưỡng nguồn nước. Giải pháp trọng tâm là phát triển nông nghiệp tuần hoàn và phục hồi rừng nhiệt đới.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/e/e4/DNA_chemical_structure.svg/520px-DNA_chemical_structure.svg.png",
        "caption": "Cấu trúc hóa học chuỗi xoắn kép DNA và liên kết hydro bổ sung A-T, G-C",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:DNA_chemical_structure.svg"
      }
    },
    {
      "id": "BG_SINH_ST_06_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Chu trình Carbon: Hấp thụ CO₂ nhờ quang hợp → truyền qua lưới thức ăn → trả CO₂ về khí quyển qua hô hấp & đốt nhiên liệu",
        "Chu trình Nitrogen: Thực vật chỉ hấp thụ được NO₃⁻ và NH₄⁺ nhờ vi khuẩn cố định đạm (Rhizobium, Azotobacter)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SINH_ST_06_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 31: Sinh quyển, Khu sinh học & Chu trình Sinh–Địa–Hóa**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SU_01": [
    {
      "id": "BG_SU_01_KP_1",
      "order": 1,
      "title": "Quá trình hình thành Liên hợp quốc (Moon - Chủ đề 1 Bài 3)",
      "category": "khai_niem",
      "content": "- Bối cảnh (1941–1945): Từ Tuyên bố Luân Đôn (1941), Hội nghị Tê-hê-ran (1943), Hội nghị I-an-ta (2/1945) thống nhất thành lập tổ chức quốc tế lớn nhất hành tinh, tới Hội nghị San Francisco (4–6/1945) thông qua Hiến chương (có hiệu lực **24/10/1945**).\n- **Nguyên tắc hoạt động cơ bản:** Bình đẳng chủ quyền; tôn trọng toàn vẹn lãnh thổ; giải quyết tranh chấp bằng biện pháp hòa bình; không can thiệp công việc nội bộ; chung sống hòa bình và sự nhất trí của 5 nước lớn (P5).\n- **Quan hệ Việt Nam – Liên hợp quốc:** Việt Nam là thành viên tích cực từ 1977, hai lần đảm nhiệm Ủy viên không thường trực HĐBA (2008–2009 và 2020–2021) và cử lực lượng tham gia gìn giữ hòa bình quốc tế.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Flag_of_the_United_Nations.svg/520px-Flag_of_the_United_Nations.svg.png",
        "caption": "Biểu trưng Liên hợp quốc thành lập năm 1945 nhằm duy trì hòa bình thế giới",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Flag_of_the_United_Nations.svg"
      }
    },
    {
      "id": "BG_SU_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Thành lập chính thức: 24/10/1945 (Hiến chương Liên hợp quốc có hiệu lực), trụ sở tại New York",
        "5 Ủy viên thường trực Hội đồng Bảo an (quyền phủ quyết): Liên Xô (Nga), Mỹ, Anh, Pháp, Trung Quốc",
        "3 trụ cột hoạt động chính: Duy trì hòa bình an ninh; Thúc đẩy phát triển bền vững; Bảo đảm quyền con người",
        "Việt Nam gia nhập Liên hợp quốc năm 1977 (thành viên thứ 149)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SU_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 1: Liên hợp quốc — Bối cảnh, Mục tiêu, Nguyên tắc & Vai trò**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SU_02": [
    {
      "id": "BG_SU_02_KP_1",
      "order": 1,
      "title": "Sự hình thành và Quá trình tồn tại (Moon - Chủ đề 1 Bài 1)",
      "category": "khai_niem",
      "content": "- **Giai đoạn 1945 – đầu những năm 70:** Xác lập trật tự hai cực do Mỹ đứng đầu tư bản chủ nghĩa và Liên Xô đứng đầu xã hội chủ nghĩa; tuy không nổ ra chiến tranh trực tiếp giữa hai siêu cường nhưng diễn ra nhiều cuộc chiến tranh cục bộ (Triều Tiên, Việt Nam).\n- **Giai đoạn đầu 1970s – 1991:** Xu thế hòa hoãn Đông – Tây (Hiệp định SALT I 1972, Định ước Hen-xin-ki 1975); đến cuộc gặp Malta (12/1989) Mỹ–Xô tuyên bố chấm dứt Chiến tranh lạnh và năm **1991** trật tự hai cực chính thức sụp đổ.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Flag_of_the_United_Nations.svg/520px-Flag_of_the_United_Nations.svg.png",
        "caption": "Biểu trưng Liên hợp quốc thành lập năm 1945 nhằm duy trì hòa bình thế giới",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Flag_of_the_United_Nations.svg"
      }
    },
    {
      "id": "BG_SU_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Hội nghị I-an-ta (2/1945): Mỹ, Anh, Liên Xô phân chia khu vực ảnh hưởng tại châu Âu & châu Á",
        "Giai đoạn đối đầu (1947–đầu 1970s): Học thuyết Truman, Kế hoạch Marshall, NATO (1949) ↔ Vác-sa-va (1955)",
        "Sụp đổ hoàn toàn năm 1991 khi Liên Xô tan rã và Tổ chức Vác-sa-va chấm dứt hoạt động"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SU_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 2: Trật tự thế giới Hai cực I-an-ta (1945–1991)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SU_03": [
    {
      "id": "BG_SU_03_KP_1",
      "order": 1,
      "title": "Các Xu thế phát triển và Xu thế Đa cực (Moon - Chủ đề 1 Bài 2)",
      "category": "khai_niem",
      "content": "- Thế giới chuyển từ đối đầu sang **đối thoại, hợp tác cùng phát triển**, lấy **phát triển kinh tế** làm trọng tâm sức mạnh quốc gia.\n- **Xu thế đa cực** biểu hiện ở việc không còn một siêu cường nào chi phối tuyệt đối toàn cầu; các trung tâm quyền lực như **Mỹ, Trung Quốc, EU, Nhật Bản, Liên bang Nga, Ấn Độ** cùng các tổ chức khu vực (ASEAN, G20) giữ vai trò ngày càng lớn, tạo cả thời cơ thu hút vốn/công nghệ và thách thức cạnh tranh đối với Việt Nam.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Flag_of_the_United_Nations.svg/520px-Flag_of_the_United_Nations.svg.png",
        "caption": "Biểu trưng Liên hợp quốc thành lập năm 1945 nhằm duy trì hòa bình thế giới",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Flag_of_the_United_Nations.svg"
      }
    },
    {
      "id": "BG_SU_03_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "5 xu thế chính sau Chiến tranh lạnh: Lấy phát triển kinh tế làm trung tâm; Đối thoại hợp tác; Xu thế đa cực; Toàn cầu hóa",
        "Xu thế đa cực: Mỹ suy giảm tương đối, trỗi dậy của Trung Quốc, Ấn Độ, EU, Nhật Bản, Liên bang Nga"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SU_03_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 3: Trật tự thế giới sau Chiến tranh lạnh (1989–nay)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SU_04": [
    {
      "id": "BG_SU_04_KP_1",
      "order": 1,
      "title": "Quá trình hình thành & Mở rộng thành viên ASEAN (Moon - Chủ đề 2 Bài 4)",
      "category": "khai_niem",
      "content": "- Ra đời trong bối cảnh các nước Đông Nam Á cần hợp tác kinh tế, văn hóa và tránh bị cuốn vào xung đột Chiến tranh lạnh.\n- **Hiệp ước Thân thiện và Hợp tác ở Đông Nam Á (Hiệp ước Ba-li, 1976)** xác định nguyên tắc quan hệ: tôn trọng độc lập chủ quyền, không can thiệp nội bộ, giải quyết bất đồng bằng biện pháp hòa bình.\n- **Việt Nam gia nhập ASEAN ngày 28/7/1995** là dấu mốc đưa ASEAN thực sự trở thành mái nhà chung của Đông Nam Á hòa bình, ổn định.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Flag_of_ASEAN.svg/520px-Flag_of_ASEAN.svg.png",
        "caption": "Biểu trưng ASEAN với bó 10 nhánh lúa tượng trưng cho 10 quốc gia Đông Nam Á",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Flag_of_ASEAN.svg"
      }
    },
    {
      "id": "BG_SU_04_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Thành lập ngày 8/8/1967 tại Băng Cốc (Thái Lan) gồm 5 nước sáng lập (Tuyên bố Băng Cốc)",
        "Từ ASEAN 5 phát triển lên ASEAN 10 (Brunei 1984, Việt Nam 28/7/1995, Lào & Myanmar 1997, Campuchia 1999)",
        "Văn kiện nền tảng: Tuyên bố ZOPFAN (1971), Hiệp ước Ba-li TAC (1976), Hiến chương ASEAN (2007)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SU_04_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 4: Sự ra đời và Phát triển của Hiệp hội các quốc gia Đông Nam Á (ASEAN)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SU_05": [
    {
      "id": "BG_SU_05_KP_1",
      "order": 1,
      "title": "Ba trụ cột của Cộng đồng ASEAN (Moon - Chủ đề 2 Bài 5)",
      "category": "khai_niem",
      "content": "- Ý tưởng xây dựng Cộng đồng ASEAN khởi nguồn từ **Tầm nhìn ASEAN 2020** (1997), cụ thể hóa bằng Tuyên bố Ba-li II (2003) và chính thức hình thành ngày **31/12/2015**:\n  1. **APSC (Chính trị - An ninh):** Bảo đảm hòa bình, an ninh khu vực dựa trên luật lệ.\n  2. **AEC (Kinh tế):** Thị trường và cơ sở sản xuất thống nhất, tự do lưu chuyển hàng hóa, dịch vụ, vốn và lao động tay nghề.\n  3. **ASCC (Văn hóa - Xã hội):** Lấy con người làm trung tâm, gắn kết bản sắc, an sinh xã hội và bảo vệ môi trường.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/Flag_of_ASEAN.svg/520px-Flag_of_ASEAN.svg.png",
        "caption": "Biểu trưng ASEAN với bó 10 nhánh lúa tượng trưng cho 10 quốc gia Đông Nam Á",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Flag_of_ASEAN.svg"
      }
    },
    {
      "id": "BG_SU_05_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Chính thức thành lập Cộng đồng ASEAN ngày 31/12/2015",
        "3 Trụ cột Cộng đồng ASEAN: Chính trị - An ninh (APSC), Kinh tế (AEC), Văn hóa - Xã hội (ASCC)",
        "Định hướng phát triển: Tầm nhìn Cộng đồng ASEAN 2025 và Tầm nhìn sau 2025"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SU_05_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 5: Cộng đồng ASEAN — Từ Ý tưởng đến Hiện thực**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SU_06": [
    {
      "id": "BG_SU_06_KP_1",
      "order": 1,
      "title": "Bối cảnh, Thời cơ & Diễn biến chính (Moon - Chủ đề 3 Bài 6)",
      "category": "khai_niem",
      "content": "- Trong 15 ngày (14–28/8/1945), khởi nghĩa giành thắng lợi nhanh chóng, ít đổ máu trên cả nước với 4 tỉnh giành chính quyền sớm nhất ở cấp tỉnh (Bắc Giang, Hải Dương, Hà Tĩnh, Quảng Nam) và thắng lợi tại Hà Nội (19/8), Huế (23/8), Sài Gòn (25/8).\n- **Nguyên nhân thắng lợi & Bài học kinh nghiệm:** Sự lãnh đạo sáng suốt của Đảng Cộng sản Đông Dương và Chủ tịch Hồ Chí Minh; kết hợp sức mạnh dân tộc (khối đại đoàn kết Mặt trận Việt Minh) với thời cơ quốc tế; kết hợp đấu tranh chính trị với lực lượng vũ trang.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Flag_of_the_United_Nations.svg/520px-Flag_of_the_United_Nations.svg.png",
        "caption": "Biểu trưng Liên hợp quốc thành lập năm 1945 nhằm duy trì hòa bình thế giới",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Flag_of_the_United_Nations.svg"
      }
    },
    {
      "id": "BG_SU_06_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Thời cơ 'ngàn năm có một': Nhật đầu hàng Đồng minh (15/8/1945) trước khi quân Đồng minh kịp vào Đông Dương",
        "Nghệ thuật chớp thời cơ: Lệnh Tổng khởi nghĩa ngày 13/8/1945; Quốc dân Đại hội Tân Trào 16/8/1945",
        "2/9/1945 tại Quảng trường Ba Đình: Hồ Chí Minh đọc Tuyên ngôn Độc lập, khai sinh Nước VNDCCH"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SU_06_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 6: Cách mạng tháng Tám năm 1945**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SU_07": [
    {
      "id": "BG_SU_07_KP_1",
      "order": 1,
      "title": "Diễn biến các Giai đoạn Chính (Moon - Chủ đề 3 Bài 7)",
      "category": "khai_niem",
      "content": "- **1945–1946:** Kháng chiến ở Nam Bộ; sách lược *Hòa để tiến* (Hiệp định Sơ bộ 6/3/1946, Tạm ước 14/9/1946) tranh thủ thời gian chuẩn bị thực lực.\n- **1946–1950:** Chiến thắng Việt Bắc 1947 làm phá sản kế hoạch đánh nhanh thắng nhanh; chiến thắng Biên giới 1950 khai thông biên giới Việt–Trung và giành **thế chủ động chiến lược trên chiến trường chính Bắc Bộ**.\n- **1951–1954:** Đại hội Đảng lần II (2/1951), đỉnh cao chiến thắng **Điện Biên Phủ (7/5/1954)** đập tan hoàn toàn kế hoạch Na-va.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Flag_of_the_United_Nations.svg/520px-Flag_of_the_United_Nations.svg.png",
        "caption": "Biểu trưng Liên hợp quốc thành lập năm 1945 nhằm duy trì hòa bình thế giới",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Flag_of_the_United_Nations.svg"
      }
    },
    {
      "id": "BG_SU_07_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Đường lối kháng chiến: Toàn dân, Toàn diện, Trường kì, Tự lực cánh sinh và Tranh thủ ủng hộ quốc tế",
        "Các thắng lợi tiêu biểu: Việt Bắc Thu–Đông 1947; Biên giới Thu–Đông 1950; Tiến công chiến lược Đông–Xuân 1953–1954",
        "Đỉnh cao Điện Biên Phủ (7/5/1954) buộc Pháp kí Hiệp định Giơ-ne-vơ (21/7/1954)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SU_07_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 7: Cuộc kháng chiến chống Thực dân Pháp (1945–1954)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SU_08": [
    {
      "id": "BG_SU_08_KP_1",
      "order": 1,
      "title": "Tiến trình thắng lợi từng giai đoạn (Moon - Chủ đề 3 Bài 8)",
      "category": "khai_niem",
      "content": "- **1954–1960:** Phong trào **Đồng khởi (Bến Tre)** chuyển cách mạng miền Nam từ thế giữ gìn lực lượng sang thế tiến công, ra đời Mặt trận Dân tộc Giải phóng miền Nam Việt Nam (20/12/1960).\n- **1961–1973:** Đánh bại *Chiến tranh đặc biệt* (1961–1965), *Chiến tranh cục bộ* (1965–1968 với Tổng tiến công Tết Mậu Thân 1968) và *Việt Nam hóa chiến tranh* (1969–1973 với thắng lợi 12 ngày đêm \"Điện Biên Phủ trên không\" buộc Mỹ kí **Hiệp định Paris 27/1/1973**).\n- **1973–1975:** Chiến thắng Phước Long mở đầu cho Tổng tiến công Mùa Xuân 1975, giải phóng hoàn toàn miền Nam vào **11 giờ 30 ngày 30/4/1975**.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Flag_of_the_United_Nations.svg/520px-Flag_of_the_United_Nations.svg.png",
        "caption": "Biểu trưng Liên hợp quốc thành lập năm 1945 nhằm duy trì hòa bình thế giới",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Flag_of_the_United_Nations.svg"
      }
    },
    {
      "id": "BG_SU_08_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Nhiệm vụ 2 miền: Miền Bắc xây dựng CNXH (hậu phương lớn); Miền Nam tiếp tục cách mạng dân tộc dân chủ",
        "Đánh bại các chiến lược Mỹ: Chiến tranh đơn phương (Đồng khởi 1960), Chiến tranh đặc biệt (Ấp Bắc 1963), Chiến tranh cục bộ (Mậu Thân 1968), Việt Nam hóa chiến tranh (Điện Biên Phủ trên không 1972 → Hiệp định Paris 27/1/1973)",
        "Tổng tiến công Mùa Xuân 1975: Tây Nguyên → Huế - Đà Nẵng → Chiến dịch Hồ Chí Minh toàn thắng (30/4/1975)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SU_08_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 8: Cuộc kháng chiến chống Mỹ, cứu nước (1954–1975)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SU_09": [
    {
      "id": "BG_SU_09_KP_1",
      "order": 1,
      "title": "Bảo vệ Chủ quyền Toàn vẹn Lãnh thổ & Bài học Lịch sử (Moon - Chủ đề 3 Bài 9)",
      "category": "khai_niem",
      "content": "- Nhân dân Việt Nam kiên quyết đấu tranh bảo vệ biên giới Tây Nam (1975–1979), biên giới phía Bắc (1979–1989) và giữ vững chủ quyền biển đảo ở Hoàng Sa, Trường Sa bằng cả thực lực và luật pháp quốc tế (UNCLOS 1982).\n- **Bài học xuyên suốt từ 1945 đến nay:** Giữ vững vai trò lãnh đạo của Đảng; phát huy sức mạnh khối đại đoàn kết toàn dân tộc; kết hợp sức mạnh dân tộc với sức mạnh thời đại.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Flag_of_the_United_Nations.svg/520px-Flag_of_the_United_Nations.svg.png",
        "caption": "Biểu trưng Liên hợp quốc thành lập năm 1945 nhằm duy trì hòa bình thế giới",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Flag_of_the_United_Nations.svg"
      }
    },
    {
      "id": "BG_SU_09_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Bảo vệ biên giới Tây Nam (1975–1979): Phản công đánh bại tập đoàn Pôn Pốt, giúp nhân dân Campuchia thoát họa diệt chủng (7/1/1979)",
        "Bảo vệ biên giới phía Bắc (1979–1989): Đấu tranh kiên cường bảo vệ 6 tỉnh biên giới (2/1979) và mặt trận Vị Xuyên",
        "Bảo vệ chủ quyền Biển Đông: Khẳng định chủ quyền không thể tranh cãi với 2 quần đảo Hoàng Sa và Trường Sa"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SU_09_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 9: Đấu tranh Bảo vệ Tổ quốc từ sau 4/1975 đến nay & Bài học lịch sử**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SU_10": [
    {
      "id": "BG_SU_10_KP_1",
      "order": 1,
      "title": "Bối cảnh và Tiến trình Đổi mới (Moon - Chủ đề 4 Bài 10)",
      "category": "khai_niem",
      "content": "- **Bối cảnh thập niên 80:** Việt Nam lâm vào khủng hoảng kinh tế – xã hội gay gắt, lạm phát phi mã; trên thế giới xu thế hòa hoãn, toàn cầu hóa và cải cách đang diễn ra mạnh mẽ.\n- **Đại hội VI (12/1986)** mở ra bước ngoặt: Xóa bỏ cơ chế tập trung quan liêu bao cấp, phát triển kinh tế nhiều thành phần theo định hướng XHCN, triển khai Ba chương trình kinh tế lớn (lương thực-thực phẩm, hàng tiêu dùng, hàng xuất khẩu).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Flag_of_the_United_Nations.svg/520px-Flag_of_the_United_Nations.svg.png",
        "caption": "Biểu trưng Liên hợp quốc thành lập năm 1945 nhằm duy trì hòa bình thế giới",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Flag_of_the_United_Nations.svg"
      }
    },
    {
      "id": "BG_SU_10_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Khởi xướng tại Đại hội đại biểu toàn quốc lần thứ VI của Đảng (12/1986)",
        "Nguyên tắc Đổi mới: Không thay đổi mục tiêu CNXH mà đổi mới tư duy kinh tế (kinh tế hàng hóa nhiều thành phần), giữ ổn định chính trị",
        "3 Giai đoạn chính: 1986–1995 (khởi đầu & vượt khủng hoảng), 1996–2006 (CNH–HĐH & hội nhập), 2006–nay (hội nhập sâu rộng)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SU_10_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 10: Bối cảnh Lịch sử và Khái quát Công cuộc Đổi mới ở Việt Nam (1986–nay)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SU_11": [
    {
      "id": "BG_SU_11_KP_1",
      "order": 1,
      "title": "Thành tựu và Bài học Đổi mới (Moon - Chủ đề 4 Bài 11)",
      "category": "khai_niem",
      "content": "- **Chính trị – Xã hội:** Xây dựng Nhà nước pháp quyền XHCN; xóa đói giảm nghèo ấn tượng được Liên hợp quốc ghi nhận; nâng cao chỉ số phát triển con người HDI và an sinh xã hội.\n- **Đối ngoại:** Thực hiện đường lối đa phương hóa, đa dạng hóa, Việt Nam là bạn, là đối tác tin cậy và thành viên có trách nhiệm của cộng đồng quốc tế.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Flag_of_the_United_Nations.svg/520px-Flag_of_the_United_Nations.svg.png",
        "caption": "Biểu trưng Liên hợp quốc thành lập năm 1945 nhằm duy trì hòa bình thế giới",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Flag_of_the_United_Nations.svg"
      }
    },
    {
      "id": "BG_SU_11_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Kinh tế: Thoát khỏi khủng hoảng (1996), gia nhập nhóm thu nhập trung bình (2008), giữ vững tăng trưởng cao",
        "Đối ngoại & Hội nhập: Bình thường hóa quan hệ Mỹ (1995), gia nhập ASEAN (1995), APEC (1998), WTO (2007)",
        "Bài học: Đổi mới toàn diện đồng bộ nhưng trọng tâm là kinh tế; kiên trì độc lập tự chủ và đại đoàn kết"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SU_11_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 11: Thành tựu cơ bản & Bài học kinh nghiệm của Công cuộc Đổi mới**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SU_12": [
    {
      "id": "BG_SU_12_KP_1",
      "order": 1,
      "title": "Đối ngoại Thời kì Tiền khởi nghĩa (chương trình lớp 12 Chủ đề 5)",
      "category": "khai_niem",
      "content": "- Từ các sĩ phu yêu nước Phan Bội Châu, Phan Châu Trinh đến bước ngoặt **Nguyễn Ái Quốc** (1911–1941) đặt cách mạng Việt Nam thành một bộ phận khăng khít của phong trào cách mạng thế giới và hợp tác với lực lượng Đồng minh chống phát xít Nhật (1941–1945).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Flag_of_the_United_Nations.svg/520px-Flag_of_the_United_Nations.svg.png",
        "caption": "Biểu trưng Liên hợp quốc thành lập năm 1945 nhằm duy trì hòa bình thế giới",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Flag_of_the_United_Nations.svg"
      }
    },
    {
      "id": "BG_SU_12_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Phong trào Đông Du & Duy Tân đầu thế kỉ XX tìm kiếm ngoại viện Nhật–Trung",
        "Hoạt động của Nguyễn Ái Quốc tại Pháp, Quốc tế Cộng sản (Liên Xô) & Trung Quốc (1911–1945) kết nối cách mạng Việt Nam với thế giới"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SU_12_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 12: Hoạt động Đối ngoại Việt Nam trong Đấu tranh Giành Độc lập (1900–1945)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SU_13": [
    {
      "id": "BG_SU_13_KP_1",
      "order": 1,
      "title": "Ngoại giao phục vụ Kháng chiến (1945–1975)",
      "category": "khai_niem",
      "content": "- Phương châm *\"Vừa đánh vừa đàm\"*, lấy thắng lợi trên chiến trường làm cơ sở quyết định trên bàn đàm phán (Điện Biên Phủ $\\to$ Giơ-ne-vơ 1954; Tổng tiến công 1972 $\\to$ Hiệp định Paris 1973).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Flag_of_the_United_Nations.svg/520px-Flag_of_the_United_Nations.svg.png",
        "caption": "Biểu trưng Liên hợp quốc thành lập năm 1945 nhằm duy trì hòa bình thế giới",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Flag_of_the_United_Nations.svg"
      }
    },
    {
      "id": "BG_SU_13_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "1945–1946: Ngoại giao mềm dẻo giữ chính quyền non trẻ (Hiệp định Sơ bộ 6/3, Tạm ước 14/9)",
        "1950: Thiết lập quan hệ ngoại giao với Trung Quốc, Liên Xô và các nước XHCN",
        "Mặt trận ngoại giao trở thành mặt trận chiến lược: Hiệp định Giơ-ne-vơ (1954) & Hiệp định Paris (1973)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SU_13_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 13: Hoạt động Đối ngoại Việt Nam trong Kháng chiến chống Pháp – Mỹ (1945–1975)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SU_14": [
    {
      "id": "BG_SU_14_KP_1",
      "order": 1,
      "title": "Hội nhập Quốc tế Toàn diện (1975–nay)",
      "category": "khai_niem",
      "content": "- Việt Nam thiết lập quan hệ ngoại giao với hơn 190 quốc gia, có quan hệ Đối tác chiến lược toàn diện với nhiều cường quốc (Trung Quốc, Liên bang Nga, Ấn Độ, Hàn Quốc, Hoa Kỳ, Nhật Bản...), giữ vững môi trường hòa bình để phát triển đất nước.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Flag_of_the_United_Nations.svg/520px-Flag_of_the_United_Nations.svg.png",
        "caption": "Biểu trưng Liên hợp quốc thành lập năm 1945 nhằm duy trì hòa bình thế giới",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Flag_of_the_United_Nations.svg"
      }
    },
    {
      "id": "BG_SU_14_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "1977: Gia nhập Liên hợp quốc; 1978: Kí Hiệp ước hữu nghị hợp tác với Liên Xô",
        "Từ 1986–nay: 'Thêm bạn bớt thù', bình thường hóa Trung Quốc (1991), Mỹ (1995), gia nhập ASEAN (1995), WTO (2007)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SU_14_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 14: Hoạt động Đối ngoại Việt Nam từ năm 1975 đến nay**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_SU_15": [
    {
      "id": "BG_SU_15_KP_1",
      "order": 1,
      "title": "Dấu ấn Tư tưởng và Sự nghiệp Chủ tịch Hồ Chí Minh (Chủ đề 6)",
      "category": "khai_niem",
      "content": "- Người tìm thấy con đường cứu nước đúng đắn (**cách mạng vô sản** kết hợp độc lập dân tộc gắn liền với chủ nghĩa xã hội), xây dựng Cương lĩnh chính trị đầu tiên của Đảng (2/1930) và để lại di sản tư tưởng vô giá về đạo đức, đại đoàn kết và ngoại giao hòa bình.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Flag_of_the_United_Nations.svg/520px-Flag_of_the_United_Nations.svg.png",
        "caption": "Biểu trưng Liên hợp quốc thành lập năm 1945 nhằm duy trì hòa bình thế giới",
        "sourceName": "Wikimedia Commons (Public Domain)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Flag_of_the_United_Nations.svg"
      }
    },
    {
      "id": "BG_SU_15_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Hành trình tìm đường cứu nước (5/6/1911) → đọc Luận cương Lê-nin (7/1920) → sáng lập Đảng (1930)",
        "Đọc Tuyên ngôn Độc lập (2/9/1945) & Lãnh đạo 2 cuộc kháng chiến kiến quốc",
        "UNESCO tôn vinh Anh hùng giải phóng dân tộc và Nhà văn hóa kiệt xuất của Việt Nam (1987)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_SU_15_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 15: Khái quát Cuộc đời và Sự nghiệp của Chủ tịch Hồ Chí Minh**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_01": [
    {
      "id": "BG_DIA_01_KP_1",
      "order": 1,
      "title": "Vị trí địa lí và Phạm vi lãnh thổ (Địa 12 - CĐ1 A)",
      "category": "khai_niem",
      "content": "- Việt Nam nằm ở rìa phía đông bán đảo Đông Dương, gần trung tâm khu vực Đông Nam Á; nội chí tuyến Bắc bán cầu và khu vực gió mùa châu Á.\n- **Vùng biển Việt Nam:** Gồm 5 bộ phận theo Công ước Luật Biển 1982: Nội thủy, lãnh hải, vùng tiếp giáp lãnh hải, vùng đặc quyền kinh tế (EEZ 200 hải lí) và thềm lục địa, cùng hai quần đảo lớn Hoàng Sa (Đà Nẵng) và Trường Sa (Khánh Hòa).\n- **Ý nghĩa tự nhiên:** Quy định thiên nhiên mang tính **nhiệt đới ẩm gió mùa** với 4 mùa gió phân hóa, giàu tài nguyên sinh vật & khoáng sản nhưng nhiều thiên tai (bão, lũ, hạn hán).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Điểm cực đất liền: Bắc 23°23'B (Hà Giang), Nam 8°34'B (Cà Mau), Tây 102°09'Đ (Điện Biên), Đông 109°28'Đ (Khánh Hòa)",
        "Phạm vi toàn vẹn: Vùng đất (~331 nghìn km², ~5000 km biên giới với TQ-Lào-Campuchia), Vùng biển (~1 triệu km² trên Biển Đông), Vùng trời",
        "Việt Nam nằm hoàn toàn trong múi giờ số 7 (kinh tuyến 105°Đ)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 1: Vị trí địa lí và Phạm vi lãnh thổ Việt Nam**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_02": [
    {
      "id": "BG_DIA_02_KP_1",
      "order": 1,
      "title": "Biểu hiện qua Khí hậu & Các thành phần tự nhiên (Địa 12 - CĐ1 B)",
      "category": "khai_niem",
      "content": "- **Gió mùa Đông Bắc (tháng 11 – tháng 4):** Đem lại mùa đông lạnh ở miền Bắc (đầu đông lạnh khô, cuối đông lạnh ẩm mưa phùn). Phía Nam từ dãy Bạch Mã ($16^\\circ\\text{B}$) trở vào chịu tác động **Tín phong bán cầu Bắc** tạo mùa khô rõ rệt.\n- **Gió mùa Tây Nam (tháng 5 – tháng 10):** Đem mưa lớn cho cả nước; đầu hạ gây hiệu ứng **gió phơn Tây Nam khô nóng** cho Bắc Trung Bộ.\n- **Địa hình – Đất – Sinh vật:** Quá trình phong hóa và xâm thực mạnh; **đất feralit** (giàu oxit sắt/nhôm, đỏ vàng, chua) là quá trình hình thành đất chủ đạo; cảnh quan tiêu biểu là **rừng nhiệt đới ẩm lá rộng thường xanh**.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Tính chất nhiệt đới: Tổng số giờ nắng 1400–3000 giờ/năm, nhiệt độ trung bình năm > 21°C (trừ vùng núi cao)",
        "Tính chất ẩm: Lượng mưa trung bình 1500–2000 mm/năm, độ ẩm 80–85%, cân bằng ẩm luôn dương",
        "Gió mùa: Gió mùa mùa đông (Đông Bắc) và Gió mùa mùa hạ (Tây Nam)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 2: Thiên nhiên nhiệt đới ẩm gió mùa**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_03": [
    {
      "id": "BG_DIA_03_KP_1",
      "order": 1,
      "title": "Phân hóa theo Chiều Bắc–Nam, Đông–Tây và Độ cao (Địa 12 - CĐ1 C)",
      "category": "khai_niem",
      "content": "- **3 Miền tự nhiên:**\n  1. *Miền Bắc và Đông Bắc Bắc Bộ:* Đồi núi thấp vòng cung, mùa đông lạnh đến sớm nhất, giàu than đá (Quảng Ninh), đá vôi.\n  2. *Miền Tây Bắc và Bắc Trung Bộ:* Địa hình cao nhất cả nước (dãy Hoàng Liên Sơn, đỉnh Phan-xi-păng có đủ 3 đai cao), mùa đông suy yếu dần, gió phơn rõ rệt.\n  3. *Miền Nam Trung Bộ và Nam Bộ:* Khí hậu cận xích đạo hai mùa mưa – khô đối lập, đất bazan Tây Nguyên và đất phù sa ĐBSCL màu mỡ.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_03_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Phân hóa Bắc – Nam (ranh giới dãy Bạch Mã 16°B): Miền Bắc có mùa đông lạnh (nhiệt đới gió mùa), miền Nam nóng quanh năm (cận xích đạo)",
        "Phân hóa Đông – Tây: Biển & thềm lục địa → Đồng bằng ven biển → Vùng đồi núi (Đông – Tây Trường Sơn)",
        "3 đai cao: Nhiệt đới gió mùa (dưới 600–700m miền Bắc / 900–1000m miền Nam) → Cận nhiệt đới gió mùa trên núi → Ôn đới gió mùa trên núi (> 2600m)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_03_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 3: Sự phân hóa đa dạng của thiên nhiên Việt Nam**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_04": [
    {
      "id": "BG_DIA_04_KP_1",
      "order": 1,
      "title": "Chiến lược Phát triển Bền vững Môi trường (Địa 12 - CĐ1)",
      "category": "khai_niem",
      "content": "- Kết hợp giao đất giao rừng, trồng rừng ngập mặn ven biển ứng phó biến đổi khí hậu và nước biển dâng.\n- Áp dụng nghiêm ngặt đánh giá tác động môi trường, phân loại và xử lí chất thải công nghiệp – sinh hoạt theo định hướng kinh tế tuần hoàn.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_04_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Độ che phủ rừng đang phục hồi nhưng chất lượng rừng tự nhiên giàu giảm sút → bảo vệ rừng phòng hộ, rừng đặc dụng",
        "Suy giảm đa dạng sinh học, thoái hóa đất (xói mòn miền núi, nhiễm mặn/phèn ĐBSCL) và ô nhiễm không khí/nước đô thị"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_04_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 5: Sử dụng hợp lí Tài nguyên thiên nhiên & Bảo vệ Môi trường**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_05": [
    {
      "id": "BG_DIA_05_KP_1",
      "order": 1,
      "title": "Đặc điểm & Chiến lược Phát triển Dân số (Địa 12 - CĐ2 A)",
      "category": "khai_niem",
      "content": "- **Thế mạnh:** Quy mô dân số đông (gần 100 triệu người) tạo thị trường tiêu thụ rộng lớn và lực lượng lao động trẻ dồi dào, sáng tạo.\n- **Hạn chế:** Phân bố chưa đều giữa đồng bằng với miền núi, giữa thành thị với nông thôn; già hóa dân số đặt ra áp lực y tế & an sinh xã hội.\n- **Giải pháp:** Duy trì mức sinh thay thế, tận dụng cơ cấu dân số vàng, cân bằng tỉ số giới tính khi sinh và thích ứng già hóa dân số.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_05_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Việt Nam có 54 dân tộc (Kinh ~85,3%, dân tộc thiểu số ~14,7%) và hơn 5 triệu kiều bào ở nước ngoài",
        "Mật độ dân số TB (2021): 297 người/km² — Cao nhất: ĐB sông Hồng (1091) & Đông Nam Bộ (778); Thấp nhất: Tây Nguyên (111) & TDMNBB (136)",
        "Xu hướng dân số: Đang ở thời kì 'cơ cấu dân số vàng' đồng thời tốc độ già hóa dân số nhanh"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_05_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 6: Dân số Việt Nam — Cơ cấu, Phân bố & Thế mạnh**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_06": [
    {
      "id": "BG_DIA_06_KP_1",
      "order": 1,
      "title": "Chất lượng Lao động & Vấn đề Việc làm (Địa 12 - CĐ2 B)",
      "category": "khai_niem",
      "content": "- Cơ cấu lao động theo thành phần kinh tế giảm ở khu vực Nhà nước và tăng ở khu vực Ngoài Nhà nước và Có vốn đầu tư nước ngoài (FDI).\n- **Hướng giải quyết việc làm:** Đẩy mạnh đào tạo nghề gắn với doanh nghiệp công nghệ cao, đa dạng hóa ngành nghề nông thôn, hoàn thiện thị trường lao động và xuất khẩu lao động hợp pháp.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_06_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Lực lượng lao động dồi dào (~50,6 triệu người năm 2021), tỉ lệ qua đào tạo tăng (26,2% — cao nhất ĐB sông Hồng 37%)",
        "Chuyển dịch lao động: Giảm ở nông-lâm-thủy sản, tăng ở công nghiệp-xây dựng và dịch vụ",
        "Tỉ lệ thất nghiệp tập trung cao hơn ở thành thị; thiếu việc làm chủ yếu là bài toán ở nông thôn"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_06_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 7: Lao động và Việc làm**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_07": [
    {
      "id": "BG_DIA_07_KP_1",
      "order": 1,
      "title": "Tác động của Đô thị hóa (Địa 12 - CĐ2 C)",
      "category": "khai_niem",
      "content": "- Đô thị hóa thúc đẩy tăng trưởng GDP, chuyển dịch cơ cấu lao động phi nông nghiệp, hình thành các vùng/chùm đô thị kết nối liên vùng.\n- **Thách thức:** Áp lực hạ tầng giao thông, nhà ở xã hội, ùn tắc, úng ngập và ô nhiễm môi trường đô thị.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_07_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Đô thị cổ đầu tiên: Thành Cổ Loa (thế kỉ III TCN); tỉ lệ dân thành thị 2021 đạt 37,1% (749 đô thị các loại)",
        "Phân loại 6 cấp đô thị: Loại đặc biệt (Hà Nội, TP. Hồ Chí Minh) và Loại I đến Loại V",
        "5 thành phố trực thuộc trung ương (năm 2021): Hà Nội, Hải Phòng, Đà Nẵng, TP.HCM, Cần Thơ"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_07_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 8: Đô thị hóa và Mạng lưới đô thị Việt Nam**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_08": [
    {
      "id": "BG_DIA_08_KP_1",
      "order": 1,
      "title": "Chuyển dịch cơ cấu theo hướng Công nghiệp hóa – Hiện đại hóa (Địa 12 - CĐ3)",
      "category": "khai_niem",
      "content": "- Chuyển dịch tích cực theo cả 3 khía cạnh: ngành kinh tế, thành phần kinh tế và lãnh thổ, phù hợp mục tiêu phát triển kinh tế số, kinh tế xanh và hội nhập quốc tế.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_08_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Theo ngành: Giảm tỉ trọng Nông-Lâm-Thủy sản; Tăng mạnh Công nghiệp-Xây dựng và Dịch vụ",
        "Theo thành phần: Kinh tế Nhà nước giữ vai trò chủ đạo, kinh tế tư nhân động lực quan trọng, khu vực FDI tăng nhanh",
        "Theo lãnh thổ: Hình thành các vùng chuyên canh nông nghiệp, KCN, khu công nghệ cao và 4 vùng kinh tế trọng điểm"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_08_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 10: Chuyển dịch cơ cấu kinh tế Việt Nam**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_09": [
    {
      "id": "BG_DIA_09_KP_1",
      "order": 1,
      "title": "Thế mạnh và Xu hướng Nông nghiệp Hàng hóa (Địa 12 - CĐ3 A)",
      "category": "khai_niem",
      "content": "- Nhờ khí hậu nhiệt đới ẩm gió mùa phân hóa, đất feralit cao nguyên và đất phù sa đồng bằng, nông nghiệp nước ta đang tái cơ cấu theo chuỗi giá trị, mở rộng cây công nghiệp, cây ăn quả nhiệt đới và chăn nuôi trang trại quy mô lớn.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_09_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Xu hướng nông nghiệp: Giảm tỉ trọng trồng trọt, tăng chăn nuôi & dịch vụ nông nghiệp",
        "Phát triển nông nghiệp hàng hóa tập trung, nông nghiệp xanh/hữu cơ đạt chuẩn VietGAP, GlobalGAP và OCOP",
        "Các vùng trọng điểm: Lúa gạo (ĐBSCL, ĐBSH), Cây công nghiệp lâu năm (Tây Nguyên, ĐNB)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_09_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 11: Vấn đề Phát triển Ngành Nông nghiệp**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_10": [
    {
      "id": "BG_DIA_10_KP_1",
      "order": 1,
      "title": "Lâm nghiệp và Thủy sản hướng tới Xuất khẩu Bền vững (Địa 12 - CĐ3 A)",
      "category": "khai_niem",
      "content": "- Đẩy mạnh đánh bắt xa bờ gắn với bảo vệ chủ quyền biển đảo và chuyển sang nuôi trồng thủy sản công nghệ cao đáp ứng tiêu chuẩn các thị trường khó tính (EU, Mỹ, Nhật Bản).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_10_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Lâm nghiệp: Phục hồi diện tích rừng (trồng mới >260 nghìn ha/năm), chế biến gỗ xuất khẩu tăng cao",
        "Thủy sản: 4 ngư trường trọng điểm (Cà Mau–Kiên Giang, Ninh Thuận–Bình Thuận–BRVT, Hải Phòng–Quảng Ninh, Hoàng Sa–Trường Sa)",
        "Nuôi trồng thủy sản (tôm, cá tra ĐBSCL) đẩy mạnh mô hình sinh thái tuần hoàn, truy xuất nguồn gốc"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_10_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 12: Vấn đề Phát triển Ngành Lâm nghiệp và Thủy sản**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_11": [
    {
      "id": "BG_DIA_11_KP_1",
      "order": 1,
      "title": "Cơ cấu Ngành Công nghiệp Hiện đại hóa (Địa 12 - CĐ3 B)",
      "category": "khai_niem",
      "content": "- Khai thác dầu khí tập trung ở bể **Cửu Long** và **Nam Côn Sơn**; than antraxit tập trung ở Quảng Ninh.\n- Định hướng thu hút đầu tư công nghiệp bán dẫn, điện tử công nghệ cao, năng lượng tái tạo (điện mặt trời, điện gió) và nội địa hóa nguyên phụ liệu xuất khẩu.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_11_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Tăng tỉ trọng Công nghiệp chế biến, chế tạo; Giảm tỉ trọng công nghiệp khai khoáng",
        "Mũi nhọn bứt phá: Sản xuất điện tử – máy vi tính (tập trung ĐBSH, ĐNB), Điện lực (Thủy điện, Nhiệt điện, Năng lượng tái tạo), Dệt may & Chế biến thực phẩm"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_11_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 15–16: Chuyển dịch cơ cấu Ngành Công nghiệp & Các ngành trọng điểm**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_12": [
    {
      "id": "BG_DIA_12_KP_1",
      "order": 1,
      "title": "Hạ tầng Kết nối Giao thông & Chuyển đổi số Viễn thông (Địa 12 - CĐ3 C)",
      "category": "khai_niem",
      "content": "- Mạng lưới giao thông đa phương thức đang đầu tư cao tốc Bắc–Nam, cảng nước sâu trung chuyển quốc tế và đường sắt tốc độ cao nhằm giảm chi phí logistics.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_12_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Trục đường bộ xương sống Bắc–Nam: Quốc lộ 1 và Đường Hồ Chí Minh; Cảng hàng không quốc tế: Nội Bài, Đà Nẵng, Tân Sơn Nhất",
        "Đường biển (34 cảng biển) giữ vai trò chủ đạo vận chuyển hàng xuất nhập khẩu",
        "Viễn thông: 99,8% dân số phủ sóng 4G, phát triển 5G và 7 tuyến cáp quang biển"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_12_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 20: Giao thông vận tải và Bưu chính viễn thông**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_13": [
    {
      "id": "BG_DIA_13_KP_1",
      "order": 1,
      "title": "Thương mại Trong nước, Xuất nhập khẩu và Du lịch (Địa 12 - CĐ3 C)",
      "category": "khai_niem",
      "content": "- Đông Nam Bộ và Đồng bằng sông Hồng dẫn đầu quy mô bán lẻ và ngoại thương; mạng lưới trung tâm du lịch quốc gia gồm Hà Nội, Huế, Đà Nẵng, Hải Phòng, TP.HCM...",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_13_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Nội thương đa dạng & thương mại điện tử tăng nhanh; Ngoại thương đạt kim ngạch 669 tỉ USD (2021), xuất siêu 3,2 tỉ USD",
        "Thị trường xuất khẩu chính: Hoa Kỳ, Trung Quốc, Hàn Quốc, Nhật Bản",
        "Du lịch phát triển thành ngành kinh tế mũi nhọn gắn với du lịch xanh, sinh thái & di sản"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_13_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 21: Thương mại và Du lịch**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_14": [
    {
      "id": "BG_DIA_14_KP_1",
      "order": 1,
      "title": "Khai thác Thế mạnh TDMN Bắc Bộ (Địa 12 - CĐ4 A)",
      "category": "khai_niem",
      "content": "- Kết hợp khai khoáng – thủy điện – cây công nghiệp cận nhiệt (chè) và kinh tế cửa khẩu biên giới Việt–Trung, gắn chặt bảo vệ rừng đầu nguồn sông Hồng.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_14_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "14 tỉnh (diện tích lớn nhất ~95,2 nghìn km²); Giàu khoáng sản bậc nhất (sắt, thiếc, apatit Lào Cai, đất hiếm)",
        "Trữ năng thủy điện lớn nhất cả nước (Sông Đà: Sơn La 2400 MW, Hòa Bình, Lai Châu)",
        "Thế mạnh nông nghiệp: Chè (Thái Nguyên, Phú Thọ), dược liệu quý Sa Pa, chăn nuôi trâu bò cao nguyên"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_14_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 23: Trung du và Miền núi Bắc Bộ**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_15": [
    {
      "id": "BG_DIA_15_KP_1",
      "order": 1,
      "title": "Phát triển Kinh tế – Xã hội ĐB sông Hồng (Địa 12 - CĐ4 B)",
      "category": "khai_niem",
      "content": "- Nằm ở hạt nhân vùng động lực phía Bắc với hạ tầng kết nối hàng hải – hàng không đồng bộ và nền văn hiến lâu đời.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_15_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Mật độ dân số cao nhất cả nước (1091 người/km²); Lao động qua đào tạo cao nhất (37%); Tam giác Hà Nội – Hải Phòng – Quảng Ninh",
        "Công nghiệp phát triển lâu đời & tăng nhanh (điện tử, máy tính, cơ khí, cảng biển Hải Phòng)",
        "Hạn chế: Thiếu nguyên nhiên liệu tại chỗ, mật độ dân cao gây sức ép việc làm & môi trường"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_15_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 24: Đồng bằng sông Hồng**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_16": [
    {
      "id": "BG_DIA_16_KP_1",
      "order": 1,
      "title": "Thế mạnh Liên hoàn Nông – Lâm – Ngư Bắc Trung Bộ (Địa 12 - CĐ4 C)",
      "category": "khai_niem",
      "content": "- Phát triển hành lang kinh tế Đông–Tây (Quốc lộ 7, 8, 9 nối Lào ra cảng biển Vũng Áng, Nghi Sơn, Chân Mây).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_16_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Cả 6 tỉnh đều kéo dài theo chiều Tây–Đông: Miền núi (Tây) → Đồng bằng → Biển (Đông)",
        "Hình thành cơ cấu liên hoàn Nông – Lâm – Ngư: Rừng giàu (Nghệ An, Thanh Hóa), cây công nghiệp lâu năm trên feralit, nuôi thủy sản nước lợ",
        "Thiên tai đặc trưng: Bão lớn và gió phơn Tây Nam khô nóng"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_16_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 25: Bắc Trung Bộ (Cơ cấu Nông–Lâm–Ngư nghiệp)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_17": [
    {
      "id": "BG_DIA_17_KP_1",
      "order": 1,
      "title": "Phát triển Kinh tế Biển Duyên hải Nam Trung Bộ (Địa 12 - CĐ4)",
      "category": "khai_niem",
      "content": "- Tận dụng lợi thế mặt tiền Biển Đông phát triển lọc hóa dầu (Dung Quất), trung tâm logistics, công nghiệp năng lượng tái tạo và du lịch biển quốc tế (Đà Nẵng, Hội An, Nha Trang).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_17_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Bờ biển dài nhiều vũng vịnh kín gió xây dựng cảng nước sâu (Đà Nẵng, Dung Quất, Quy Nhơn, Cam Ranh, Vân Phong)",
        "Nghề cá biển trọng điểm (Ninh Thuận–Bình Thuận–BRVT), sản xuất muối, du lịch biển đảo & điện gió"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_17_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 26: Duyên hải Nam Trung Bộ — Kinh tế Biển & Cảng nước sâu**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_18": [
    {
      "id": "BG_DIA_18_KP_1",
      "order": 1,
      "title": "Bảo vệ Rừng và Phát triển Cây Công nghiệp Tây Nguyên (Địa 12 - CĐ4 D)",
      "category": "khai_niem",
      "content": "- Giải pháp bền vững: Ngăn chặn nạn phá rừng bảo vệ nguồn nước ngầm mùa khô, chế biến sâu cà phê/hồ tiêu xuất khẩu và quản lí môi trường bùn đỏ bauxite.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_18_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "5 tỉnh (54,7 nghìn km²), vùng DUY NHẤT không giáp biển, tiếp giáp Hạ Lào & Đông Bắc Campuchia",
        "Đất đỏ bazan màu mỡ trên các cao nguyên xếp tầng → Cà phê (số 1 cả nước ở Đắk Lắk), Chè (Lâm Đồng), Cao su, Hồ tiêu",
        "Bậc thang thủy điện (Yaly sông Xê Xan) & Khai thác chế biến alumin từ quặng bauxite"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_18_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 28: Tây Nguyên — Cây Công nghiệp, Thủy điện & Khoáng sản Bauxite**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_19": [
    {
      "id": "BG_DIA_19_KP_1",
      "order": 1,
      "title": "Khai thác Tổng hợp Kinh tế Biển và Công nghệ cao ở Đông Nam Bộ (Địa 12 - CĐ4 E)",
      "category": "khai_niem",
      "content": "- Đẩy mạnh công nghiệp bán dẫn – phần mềm – logistics – tài chính tại Tứ giác TP.HCM – Bình Dương – Đồng Nai – Bà Rịa Vũng Tàu gắn với bảo vệ rừng ngập mặn Cần Giờ.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_19_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "TP. Hồ Chí Minh và 5 tỉnh: Dẫn đầu cả nước về tỉ trọng GDP công nghiệp, dịch vụ & thu hút FDI",
        "Trữ lượng dầu khí lớn nhất thềm lục địa; Trung tâm chuyên canh cây cao su, điều, hồ tiêu",
        "Hồ Dầu Tiếng, Trị An giải quyết nước tưới mùa khô và năng lượng"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_19_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 29: Đông Nam Bộ — Đầu tàu Công nghiệp & Dịch vụ**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_20": [
    {
      "id": "BG_DIA_20_KP_1",
      "order": 1,
      "title": "Chuyển đổi Mô hình Nông nghiệp Bền vững ĐBSCL (Địa 12 - CĐ4 F)",
      "category": "khai_niem",
      "content": "- *\"Sống chung với lũ\"* kết hợp **ngọt hóa**, chuyển dịch cơ cấu mùa vụ tôm–lúa thích ứng hạn mặn và bảo vệ hệ sinh thái rừng tràm, rừng ngập mặn ven biển.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_20_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Cần Thơ và 12 tỉnh (~40,9 nghìn km²): Vùng trọng điểm số 1 về lúa gạo, thủy sản & trái cây",
        "3 nhóm đất chính: Đất phù sa ngọt (~1,2 tr ha), đất phèn (~1,6 tr ha), đất mặn (~75 vạn ha)",
        "Thách thức cấp bách: Xâm nhập mặn, thiếu nước ngọt mùa khô, sạt lở & biến đổi khí hậu"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_20_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 30: Đồng bằng sông Cửu Long — Sử dụng hợp lí Tự nhiên**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_21": [
    {
      "id": "BG_DIA_21_KP_1",
      "order": 1,
      "title": "Vai trò Động lực của 4 Vùng Kinh tế Trọng điểm (Địa 12 - CĐ5)",
      "category": "khai_niem",
      "content": "- Bốn vùng kinh tế trọng điểm đóng góp tỉ trọng áp đảo vào GDP, ngân sách và kim ngạch xuất khẩu quốc gia, định hình các cực tăng trưởng lan tỏa tới toàn bộ nền kinh tế.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_21_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Bắc Bộ (7 tỉnh/TP, ~26% GDP cả nước): Tam giác Hà Nội – Hải Phòng – Quảng Ninh",
        "Miền Trung (5 tỉnh/TP): Đà Nẵng là cực tăng trưởng bản lề Bắc–Nam, Đông–Tây",
        "Phía Nam (8 tỉnh/TP, >33% GDP cả nước, ~1/2 số KCN cả nước): TP.HCM dẫn đầu công nghệ cao & tài chính",
        "Vùng ĐBSCL (Cần Thơ, An Giang, Kiên Giang, Cà Mau): Trung tâm nông nghiệp công nghệ cao quốc gia"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_21_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 32: Phát triển 4 Vùng Kinh tế Trọng điểm Việt Nam**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_DIA_22": [
    {
      "id": "BG_DIA_22_KP_1",
      "order": 1,
      "title": "Chiến lược Biển Việt Nam (Địa 12 - CĐ1 & CĐ5)",
      "category": "khai_niem",
      "content": "- Kiên quyết bảo vệ chủ quyền, quyền chủ quyền và quyền tài phán theo luật pháp quốc tế (UNCLOS 1982), đồng thời phát triển bền vững các ngành kinh tế biển xanh và đảo tiền tiêu.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2c/Vietnam_topographic_map-fr.svg/360px-Vietnam_topographic_map-fr.svg.png",
        "caption": "Bản đồ địa hình tự nhiên Việt Nam với sự phân hóa Bắc - Nam và Đông - Tây",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:Vietnam_topographic_map-fr.svg"
      }
    },
    {
      "id": "BG_DIA_22_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Vùng biển ~1 triệu km² trên tuyến hàng hải quốc tế huyết mạch Á – Âu – Thái Bình Dương",
        "Kết hợp kinh tế biển (dầu khí, cảng biển, đánh bắt xa bờ, du lịch biển) với giữ vững chủ quyền Hoàng Sa, Trường Sa"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_DIA_22_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Bài 33: Phát triển Kinh tế & Đảm bảo An ninh Quốc phòng Biển Đông**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U1_01": [
    {
      "id": "BG_ANH_U1_01_KP_1",
      "order": 1,
      "title": "Từ vựng & Cấu trúc cốt lõi Unit 1 (Tài liệu Cô Vũ Thị Mai Phương)",
      "category": "khai_niem",
      "content": "- **Từ vựng trọng tâm:** *surgeon* (bác sĩ phẫu thuật), *army* (quân đội), *diary* (nhật kí), *resistance war*, *experience* (trải nghiệm), *enemy* (kẻ thù), *devote* (cống hiến).\n- **Cấu trúc đáng nhớ:** `devote sth to (doing) sth` (cống hiến cái gì cho); `be admired for sth` (được ngưỡng mộ vì); `follow in one's footsteps`.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U1_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "admire (v) /ədˈmaɪər/: ngưỡng mộ; devote sth to sth (v): cống hiến cho",
        "resistance war (n): cuộc kháng chiến; impressive (adj): đầy ấn tượng",
        "be admired for sth; devote one's life to doing sth"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U1_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 1: Life Stories We Admire — Từ vựng & Ngữ cảnh (Getting Started)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U1_02": [
    {
      "id": "BG_ANH_U1_02_KP_1",
      "order": 1,
      "title": "Phân biệt Thì Quá khứ đơn & Quá khứ tiếp diễn (Cô Vũ Thị Mai Phương - p.15)",
      "category": "khai_niem",
      "content": "- **Đang diễn ra + hành động xen vào:** *I **was reading** a book when the phone **rang**.*\n- **Hai hành động song song:** *While I **was reading** a book, my sister **was working** last night.*\n- **Mệnh đề cách thức:** `as if / as though / like` sau các động từ tri giác (*look, sound, feel*).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U1_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Past Simple (S + V-ed/V2): Hành động đã kết thúc rõ mốc thời gian quá khứ hoặc chuỗi hành động liên tiếp",
        "Past Continuous (S + was/were + V-ing): Hành động đang xảy ra tại thời điểm xác định quá khứ",
        "Kết hợp WHEN / WHILE: S + was/were + V-ing + when + S + V-ed (việc đang diễn ra thì việc khác xen vào)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U1_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 1: Ngữ pháp — Quá khứ đơn vs. Quá khứ tiếp diễn**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U1_03": [
    {
      "id": "BG_ANH_U1_03_KP_1",
      "order": 1,
      "title": "Kĩ năng Đọc hiểu Tiểu sử (Global Success Unit 1)",
      "category": "khai_niem",
      "content": "- Tập trung nhận diện từ đồng nghĩa theo văn cảnh và câu hỏi tham chiếu đại từ (*it, they, which* thay thế cho danh từ/cụm nào phía trước).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U1_03_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Kĩ năng đọc tiểu sử (biography): Tìm mốc thời gian (timeline) & nguyên nhân – kết quả",
        "Collocation: achieve success, make a contribution to, pass away"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U1_03_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 1: Đọc hiểu chuyên sâu — Tiểu sử Danh nhân (Reading)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U2_01": [
    {
      "id": "BG_ANH_U2_01_KP_1",
      "order": 1,
      "title": "Quy tắc sử dụng Mạo từ a/an/the (Cô Vũ Thị Mai Phương - p.33)",
      "category": "khai_niem",
      "content": "- Dùng **a** trước phụ âm phát âm (ví dụ *a uniform* /juː/), **an** trước nguyên âm phát âm (ví dụ *an honest man*).\n- Dùng **the** cho phương hướng (*in the East*), thập kỉ (*in the 1990s*), và cụm `the + Adj` chỉ nhóm người (*the rich, the elderly*).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U2_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "a/an: Danh từ đếm được số ít chưa xác định, nhắc đến lần đầu (a university, an hour)",
        "the: Danh từ đã xác định, vật duy nhất (the Sun, the Earth), so sánh nhất, nhạc cụ (play the piano), tên quốc gia số nhiều (the US, the Philippines)",
        "Zero article (Ø): Danh từ trừu tượng chung chung, bữa ăn, ngôn ngữ, môn học, đa số quốc gia/châu lục"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U2_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 2: A Multicultural World — Từ vựng & Mạo từ (a/an/the)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U2_02": [
    {
      "id": "BG_ANH_U2_02_KP_1",
      "order": 1,
      "title": "Từ vựng Chủ đề Đa văn hóa (Global Success Unit 2)",
      "category": "khai_niem",
      "content": "- Các cặp từ khóa xuất hiện nhiều trong đề thi: *cultural identity* (bản sắc văn hóa), *origin* (nguồn gốc), *appreciate* (trân trọng), *insulting* (xúc phạm), *unfamiliar with* (không quen thuộc với).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U2_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "cultural diversity (đa dạng văn hóa), culture shock (sốc văn hóa), blend/assimilate (hòa nhập)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U2_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 2: Đọc hiểu — Giao lưu Văn hóa Toàn cầu (Reading)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U3_01": [
    {
      "id": "BG_ANH_U3_01_KP_1",
      "order": 1,
      "title": "Ngữ pháp Động từ + Giới từ & Mệnh đề `which` (Cô Vũ Thị Mai Phương - p.51)",
      "category": "khai_niem",
      "content": "- Phải phân biệt rõ `depend on`, `concentrate on`, `recover from` với cụm động từ mang nghĩa mới (`put off` = hoãn, `carry out` = tiến hành).\n- **Mệnh đề quan hệ nối tiếp:** Luôn có dấu phẩy trước **which**, và động từ sau *which* chia ở dạng **số ít** (*He recycles plastic bottles, which **helps** protect the planet.*).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U3_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Verb + Prep: care about, rely on, apologise for, prepare for, agree with, refer to, respond to",
        "Cụm động từ: work out, carry out, turn off, clean up, look after, cut down on",
        "Mệnh đề quan hệ nối tiếp (which): S + V..., which + V_số_ít (thay thế cho cả mệnh đề trước dấu phẩy)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U3_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 3: Green Living — Động từ đi với Giới từ & Mệnh đề quan hệ nối tiếp**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U3_02": [
    {
      "id": "BG_ANH_U3_02_KP_1",
      "order": 1,
      "title": "Chủ đề Sống xanh & Giảm thiểu rác thải nhựa (Unit 3)",
      "category": "khai_niem",
      "content": "- Học cách tóm tắt ý chính từng đoạn (main idea) qua câu chủ đề đầu đoạn và phân biệt thông tin *NOT mentioned* trong bài đọc 8 câu.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U3_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "contaminated (bị ô nhiễm), decompose (phân hủy), carbon footprint (dấu chân carbon), compost (phân hữu cơ)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U3_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 3: Đọc hiểu — Sống xanh và Bảo vệ Môi trường**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U4_01": [
    {
      "id": "BG_ANH_U4_01_KP_1",
      "order": 1,
      "title": "Hiện tại hoàn thành & So sánh kép (Cô Vũ Thị Mai Phương - p.67)",
      "category": "khai_niem",
      "content": "- **Mốc diễn tả lần thứ nhất/nhì:** *This is the first time I **have travelled** by plane.*\n- **Cấu trúc Càng – Càng:** *The more crowded the city gets, the higher the cost of living becomes.* Lưu ý **không** dùng lại từ `more` hai lần trước tính từ ngắn (*the larger*, không dùng *the more larger*).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U4_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "It/This/That + is/has been + the first/second time + S + have/has + Vpp",
        "Hiện tại hoàn thành với trải nghiệm: S + be + the best/most ... + S + have/has (ever) + Vpp",
        "So sánh kép tăng tiến: The + comparative + S + V, the + comparative + S + V (càng... càng...)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U4_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 4: Urbanisation — Thì Hiện tại hoàn thành & So sánh kép**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U4_02": [
    {
      "id": "BG_ANH_U4_02_KP_1",
      "order": 1,
      "title": "Chủ đề Đô thị hóa (Global Success Unit 4)",
      "category": "khai_niem",
      "content": "- Từ vựng trọng tâm trong sách: *colonial* (thuộc địa), *resident* (cư dân), *migrant* (người di cư), *fluctuate* (biến động), *upgrade* (nâng cấp), *seek* (tìm kiếm).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U4_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "population density (mật độ dân số), slum (khu ổ chuột), affordable housing (nhà ở giá phải chăng), infrastructure (hạ tầng)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U4_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 4: Đọc hiểu — Đô thị hóa và Quy hoạch bền vững**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U5_01": [
    {
      "id": "BG_ANH_U5_01_KP_1",
      "order": 1,
      "title": "Cấu trúc Câu ghép & Liên từ tương phản/nguyên nhân (Cô Vũ Thị Mai Phương - p.85)",
      "category": "khai_niem",
      "content": "- Lưu ý dấu câu: Mệnh đề 1 **; moreover,** mệnh đề 2 (trước *however / moreover / therefore* dùng dấu chấm phẩy hoặc dấu chấm, theo sau bởi dấu phẩy).\n- Từ vựng công việc: *on-the-job training*, *wage* (lương tuần), *salary* (lương tháng), *nine-to-five job*, *shift* (ca làm), *work-life balance*.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U5_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Simple Sentence: 1 mệnh đề độc lập (S + V)",
        "Compound Sentence: Liên kết qua FANBOYS (for, and, nor, but, or, yet, so) hoặc từ nối (however, moreover, therefore)",
        "Complex Sentence: Dùng liên từ phụ thuộc (although, because, since, whereas, so that)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U5_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 5: The World of Work — Câu đơn, Câu ghép & Câu phức**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U5_02": [
    {
      "id": "BG_ANH_U5_02_KP_1",
      "order": 1,
      "title": "Đọc hiểu Ứng tuyển & Định hướng Việc làm (Global Success Unit 5)",
      "category": "khai_niem",
      "content": "- Nắm vững kĩ năng đọc hiểu các đoạn quảng cáo tuyển dụng (Job Advertisements) — dạng bài **mới** xuất hiện thường xuyên trong Đề minh họa TN THPT 2025–2026.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U5_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "follow in one's footsteps (nối gót ai), go on a business trip (đi công tác), on a night shift (làm ca đêm)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U5_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 5: Đọc hiểu — Thị trường Lao động Hiện đại**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U6_01": [
    {
      "id": "BG_ANH_U6_01_KP_1",
      "order": 1,
      "title": "Câu Chủ động & Bị động Truyền khiến (Cô Vũ Thị Mai Phương - p.103)",
      "category": "khai_niem",
      "content": "- Ví dụ chủ động: *I **had** my assistant **write** the report.* / *He **got** an engineer **to repair** the heating.*\n- Ví dụ bị động: *She **had/got** her robot **repaired** yesterday.*\n- **Từ vựng AI (Unit 6):** *digital portfolio*, *self-driving*, *imitate*, *analyse*, *automate*, *capable of*, *drawback*.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U6_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Chủ động truyền khiến ('nhờ ai làm gì'): have + someone + V(nguyên thể)  |  get + someone + to-V",
        "Bị động truyền khiến ('nhờ cái gì được làm'): have / get + something + Vpp (quá khứ phân từ)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U6_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 6: Artificial Intelligence — Câu truyền khiến (Causative Form)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U6_02": [
    {
      "id": "BG_ANH_U6_02_KP_1",
      "order": 1,
      "title": "Chủ đề Công nghệ AI (Global Success Unit 6)",
      "category": "khai_niem",
      "content": "- Thực hành tìm thông tin chi tiết (*TRUE / NOT TRUE*) và phân biệt lợi ích vs. thách thức đạo đức của trí tuệ nhân tạo trong giáo dục, y tế, giao thông.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U6_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "distance learning (học từ xa), voice command (lệnh giọng nói), virtual reality (thực tế ảo)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U6_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 6: Đọc hiểu — Trí tuệ Nhân tạo trong Đời sống**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U7_01": [
    {
      "id": "BG_ANH_U7_01_KP_1",
      "order": 1,
      "title": "Cấu trúc Kết quả & Cách thức (Cô Vũ Thị Mai Phương - p.121)",
      "category": "khai_niem",
      "content": "- So sánh kỹ `so` (đi với **tính từ/trạng từ** không có danh từ theo sau, hoặc *so many/much/few/little + N*) và `such` (đi với **cụm danh từ** *(a/an) + Adj + N*).\n- **Từ vựng Truyền thông:** *the press* (báo chí), *instant* (ngay lập tức), *billboard* (biển quảng cáo), *crack down on* (trấn áp tin giả), *anonymous* (ẩn danh).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U7_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "so ... that: S + V + so + adj/adv + that + S + V",
        "such ... that: S + be + such + (a/an) + Adj + Noun + that + S + V",
        "Cách thức (làm như thể là): S + V + as if / as though + S + V (lùi thì nếu giả định không có thật)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U7_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 7: The Media — Mệnh đề trạng ngữ chỉ Kết quả & Cách thức**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U7_02": [
    {
      "id": "BG_ANH_U7_02_KP_1",
      "order": 1,
      "title": "Chủ đề Truyền thông Số (Global Success Unit 7)",
      "category": "khai_niem",
      "content": "- Rèn kĩ năng đoán nghĩa từ vựng học thuật dựa vào dấu hiệu ngữ cảnh (định nghĩa, ví dụ, từ trái nghĩa trong câu liền kề).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U7_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "mass media (truyền thông đại chúng), misinformation / fake news, credible source (nguồn đáng tin cậy)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U7_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 7: Đọc hiểu — Truyền thông Đại chúng & Mạng xã hội**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U8_01": [
    {
      "id": "BG_ANH_U8_01_KP_1",
      "order": 1,
      "title": "Ngữ pháp Điều kiện & So sánh (Cô Vũ Thị Mai Phương - p.137)",
      "category": "khai_niem",
      "content": "- Lưu ý dạng nhấn mạnh và trạng từ so sánh bất quy tắc (*good → better → best*, *far → farther/further*).\n- **Từ vựng Bảo tồn động vật:** *poach* (săn bắt trái phép), *nursery* (vườn ươm), *coral reef* (rạn san hô), *marine*, *degrade*, *captivity* (nuôi nhốt).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U8_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Điều kiện nâng cao: Unless (= If...not), Provided (that), As long as, In case",
        "So sánh bằng: as + adj/adv + as; So sánh hơn/nhất với tính từ ngắn (-er/-est) & dài (more/most)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U8_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 8: Wildlife Conservation — Mệnh đề trạng ngữ Điều kiện & So sánh**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U8_02": [
    {
      "id": "BG_ANH_U8_02_KP_1",
      "order": 1,
      "title": "Chủ đề Bảo tồn Thiên nhiên (Global Success Unit 8)",
      "category": "khai_niem",
      "content": "- Thực hành tìm đoạn văn chứa thông tin (*In which paragraph does the writer mention...?*) theo chuẩn đề thi Tốt nghiệp THPT 2025–2026.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U8_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "endangered species (loài nguy cấp), habitat loss (mất môi trường sống), reintroduce (thả lại tự nhiên)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U8_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 8: Đọc hiểu — Bảo tồn Động vật Hoang dã**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U9_01": [
    {
      "id": "BG_ANH_U9_01_KP_1",
      "order": 1,
      "title": "Cụm động từ 3 từ & Tân ngữ đi kèm (Cô Vũ Thị Mai Phương - p.153-154)",
      "category": "khai_niem",
      "content": "- Trong cụm động từ gồm 3 từ (động từ + trạng từ + giới từ), **tân ngữ luôn đứng ngay sau giới từ** (ví dụ: *live up to our expectations*, *look down on others*).\n- **Từ vựng Nghề nghiệp:** *specialty* (chuyên ngành), *barista*, *passion*, *network*, *socialise*, *adapt to*.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U9_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "keep up with (theo kịp), look down on (coi thường), live up to (đạt kì vọng)",
        "catch up on (làm bù việc gì), get on with (hòa hợp), put up with (chịu đựng), run out of (cạn kiệt)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U9_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 9: Career Paths — Cụm động từ 3 từ (Three-word Phrasal Verbs)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U9_02": [
    {
      "id": "BG_ANH_U9_02_KP_1",
      "order": 1,
      "title": "Chủ đề Hướng nghiệp (Global Success Unit 9)",
      "category": "khai_niem",
      "content": "- Luyện dạng bài **sắp xếp câu thành hội thoại / lá thư / đoạn văn hoàn chỉnh** — dạng câu hỏi mới trong cấu trúc đề thi Tiếng Anh.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U9_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "career adviser (cố vấn nghề nghiệp), soft skills / interpersonal skills, pursue a passion"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U9_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 9: Đọc hiểu — Lựa chọn Con đường Sự nghiệp**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U10_01": [
    {
      "id": "BG_ANH_U10_01_KP_1",
      "order": 1,
      "title": "Tường thuật Câu cầu khiến & Lời khuyên (Cô Vũ Thị Mai Phương - p.172)",
      "category": "khai_niem",
      "content": "- *\"Please turn off the lights,\" said my mom* $\\rightarrow$ *My mom **told me to turn off** the lights.*\n- *\"Stop making noises!\"* $\\rightarrow$ *Our teacher **ordered us to stop** making noises.*\n- **Từ vựng Học tập suốt đời:** *determination*, *obstacle*, *distraction*, *self-discipline*, *growth mindset*, *discouraged*.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U10_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Mệnh lệnh/Yêu cầu: S + told / asked / ordered + O + (not) + to-V",
        "Lời khuyên/Đề nghị/Nhắc nhở: S + advised / reminded / encouraged / warned + O + (not) + to-V",
        "Đề xuất hành động: S + offered + to-V  |  S + suggested + V-ing"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U10_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 10: Lifelong Learning — Lời dẫn gián tiếp với Mệnh lệnh, Yêu cầu, Đề nghị**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_U10_02": [
    {
      "id": "BG_ANH_U10_02_KP_1",
      "order": 1,
      "title": "Chủ đề Lifelong Learning (Global Success Unit 10)",
      "category": "khai_niem",
      "content": "- Luyện đọc điền cụm từ/mệnh đề phù hợp ngữ nghĩa cả đoạn văn (Cloze sentence insertion).",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_U10_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "broaden horizons (mở rộng tầm nhìn), well-rounded (toàn diện), stay relevant (bắt kịp thời đại)"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_U10_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Unit 10: Đọc hiểu — Học tập Suốt đời trong Kỉ nguyên Số**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_GRAM_01": [
    {
      "id": "BG_ANH_GRAM_01_KP_1",
      "order": 1,
      "title": "Tổng kết Ngữ pháp Học kì I (Review 1 Language)",
      "category": "khai_niem",
      "content": "- Rà soát bẫy hay sai: Thì hòa hợp với *since* (`HTHT + since + QKĐ`), mạo từ trước địa danh & nhạc cụ, và dạng rút gọn/mệnh đề `which`.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_GRAM_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Phối hợp thì quá khứ đơn – tiếp diễn – hiện tại hoàn thành",
        "Tóm tắt mạo từ, mệnh đề quan hệ nối tiếp và cấu trúc so sánh kép"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_GRAM_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Tổng ôn Review 1: Hệ thống Ngữ pháp HKI (Thì, Mạo từ, Giới từ & So sánh)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_GRAM_02": [
    {
      "id": "BG_ANH_GRAM_02_KP_1",
      "order": 1,
      "title": "Tổng kết Ngữ pháp Trọng tâm Đề thi THPT 2026 (Review 2 Language)",
      "category": "khai_niem",
      "content": "- Kiểm tra toàn diện ngữ pháp phân hóa từ Unit 1 đến Unit 10 chuẩn ma trận 40 câu trắc nghiệm mới.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_GRAM_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Phân biệt Because / Because of; Although / Despite / In spite of",
        "Tổng hợp Causative (have/get + O + Vpp) & Reported Speech với to-V"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_GRAM_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Tổng ôn Review 2: Câu phức, Truyền khiến, Tường thuật & Mệnh đề trạng ngữ**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_READ_01": [
    {
      "id": "BG_ANH_READ_01_KP_1",
      "order": 1,
      "title": "Chiến thuật Đạt Điểm Tối đa Phần Đọc điền & Sắp xếp (Review 3)",
      "category": "khai_niem",
      "content": "- Làm chắc chắn phần từ loại và liên từ dựa vào thành phần câu trước/sau chỗ trống trước khi dịch nghĩa sâu.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_READ_01_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Đọc điền thông báo/tờ rơi (Advertisement/Leaflet): Chú ý từ loại (N/Adj/Adv/V), giới từ cố định và rút gọn mệnh đề",
        "Sắp xếp hội thoại/đoạn văn: Tìm câu chủ đề mở đầu → từ nối liên kết (First, However, Therefore) → câu kết"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_READ_01_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Tổng ôn Đọc điền & Sắp xếp đoạn văn (Review 3 Skills)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ],
  "BG_ANH_READ_02": [
    {
      "id": "BG_ANH_READ_02_KP_1",
      "order": 1,
      "title": "Chiến thuật Đọc hiểu Nâng cao (Review 4 Skills)",
      "category": "khai_niem",
      "content": "- Áp dụng kĩ thuật *Skimming* (đọc lướt nắm ý chính từng đoạn) + *Scanning* (dò nhanh con số, tên riêng, thuật ngữ) để xử lí trọn vẹn bài đọc 8 câu trong 10–12 phút.",
      "videoTimestampSec": 45,
      "image": {
        "url": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a5/English_tenses_timeline.svg/600px-English_tenses_timeline.svg.png",
        "caption": "Trục thời gian minh họa cách dùng các thì tiếng Anh (Past Simple vs Past Continuous)",
        "sourceName": "Wikimedia Commons (CC BY-SA)",
        "sourceUrl": "https://commons.wikimedia.org/wiki/File:English_tenses_timeline.svg"
      }
    },
    {
      "id": "BG_ANH_READ_02_KP_2",
      "order": 2,
      "title": "Hệ thống công thức & Quy tắc cốt lõi cần nhớ",
      "category": "cong_thuc",
      "content": "Tổng hợp các công thức và dấu hiệu nhận biết xuất hiện thường xuyên trong bài tập và đề thi:",
      "formulas": [
        "Paraphrasing câu hỏi: Tìm từ khóa đồng nghĩa giữa đáp án với dòng tương ứng trong bài",
        "Câu hỏi BEST summarizes / infer: Loại trừ đáp án quá hẹp (chỉ nói 1 chi tiết) hoặc suy diễn sai lệch"
      ],
      "videoTimestampSec": 320
    },
    {
      "id": "BG_ANH_READ_02_KP_3",
      "order": 3,
      "title": "Lưu ý tránh bẫy & Mẹo kiểm tra nhanh",
      "category": "luu_y",
      "content": "- Đọc kỹ điều kiện xác định, đơn vị đo và yêu cầu hỏi của đề bài trong chủ đề **Tổng ôn Đọc hiểu Học thuật 8 câu chương trình THPT mới (Review 4 Skills)**.\n- Với câu Đúng/Sai 4 ý: kiểm tra độc lập từng mệnh đề, tránh suy diễn cảm tính.\n- Với câu Trả lời ngắn: kiểm tra quy tắc làm tròn và đơn vị trước khi điền đáp án.",
      "videoTimestampSec": 510
    }
  ]
};
