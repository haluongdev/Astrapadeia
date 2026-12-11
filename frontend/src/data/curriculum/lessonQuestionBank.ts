// Ngân hàng câu hỏi bài giảng & mở rộng chuẩn tỷ lệ 70% bài giảng + 30% mở rộng
// Được đồng bộ với Backend QTND tại backend/storage/app/curriculum/lesson_questions.json
import type { Question } from '../../types';

export const LESSON_QUESTION_BANK: Question[] = [
  {
    "id": "Q_BG_TOAN_KSHS_01_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hàm số $y = x^3 - 3x^2 + 2$. Hàm số nghịch biến trên khoảng nào sau đây?",
    "options": [
      "A. $(0; 2)$",
      "B. $(-\\infty; 0)$",
      "C. $(2; +\\infty)$",
      "D. $(-2; 0)$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 6x = 3x(x - 2) < 0 \\Leftrightarrow 0 < x < 2$. Vậy hàm số nghịch biến trên $(0; 2)$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đạo hàm",
      "Tính đơn điệu"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Điểm cực tiểu của hàm số $y = x^3 - 6x^2 + 2$ là:",
    "options": [
      "A. $x = 0$",
      "B. $x = 4$",
      "C. $x = 2$",
      "D. $x = -4$"
    ],
    "correctOptionIndex": 1,
    "explanation": "Giải $y' = 3x(x - 4) = 0 \\Leftrightarrow x = 0$ hoặc $x = 4$. Đạo hàm đổi dấu từ âm sang dương qua $x = 4$ nên $x_{CT} = 4$ ($y_{CT} = -30$).",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Cực trị",
      "Hàm bậc 3"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hàm số $y = x^3 - 9x^2 + 2$. Hàm số nghịch biến trên khoảng nào sau đây?",
    "options": [
      "A. $(0; 6)$",
      "B. $(-\\infty; 0)$",
      "C. $(6; +\\infty)$",
      "D. $(-6; 0)$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 18x = 3x(x - 6) < 0 \\Leftrightarrow 0 < x < 6$. Vậy hàm số nghịch biến trên $(0; 6)$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đạo hàm",
      "Tính đơn điệu"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Điểm cực tiểu của hàm số $y = x^3 - 12x^2 + 2$ là:",
    "options": [
      "A. $x = 0$",
      "B. $x = 8$",
      "C. $x = 4$",
      "D. $x = -8$"
    ],
    "correctOptionIndex": 1,
    "explanation": "Giải $y' = 3x(x - 8) = 0 \\Leftrightarrow x = 0$ hoặc $x = 8$. Đạo hàm đổi dấu từ âm sang dương qua $x = 8$ nên $x_{CT} = 8$ ($y_{CT} = -254$).",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Cực trị",
      "Hàm bậc 3"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hàm số $y = x^3 - 15x^2 + 2$. Hàm số nghịch biến trên khoảng nào sau đây?",
    "options": [
      "A. $(0; 10)$",
      "B. $(-\\infty; 0)$",
      "C. $(10; +\\infty)$",
      "D. $(-10; 0)$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 30x = 3x(x - 10) < 0 \\Leftrightarrow 0 < x < 10$. Vậy hàm số nghịch biến trên $(0; 10)$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đạo hàm",
      "Tính đơn điệu"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Điểm cực tiểu của hàm số $y = x^3 - 18x^2 + 2$ là:",
    "options": [
      "A. $x = 0$",
      "B. $x = 12$",
      "C. $x = 6$",
      "D. $x = -12$"
    ],
    "correctOptionIndex": 1,
    "explanation": "Giải $y' = 3x(x - 12) = 0 \\Leftrightarrow x = 0$ hoặc $x = 12$. Đạo hàm đổi dấu từ âm sang dương qua $x = 12$ nên $x_{CT} = 12$ ($y_{CT} = -862$).",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Cực trị",
      "Hàm bậc 3"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Cho hàm số $y = x^3 - 21x^2 + 2$. Hàm số nghịch biến trên khoảng nào sau đây?",
    "options": [
      "A. $(0; 14)$",
      "B. $(-\\infty; 0)$",
      "C. $(14; +\\infty)$",
      "D. $(-14; 0)$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 42x = 3x(x - 14) < 0 \\Leftrightarrow 0 < x < 14$. Vậy hàm số nghịch biến trên $(0; 14)$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đạo hàm",
      "Tính đơn điệu"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Điểm cực tiểu của hàm số $y = x^3 - 24x^2 + 2$ là:",
    "options": [
      "A. $x = 0$",
      "B. $x = 16$",
      "C. $x = 8$",
      "D. $x = -16$"
    ],
    "correctOptionIndex": 1,
    "explanation": "Giải $y' = 3x(x - 16) = 0 \\Leftrightarrow x = 0$ hoặc $x = 16$. Đạo hàm đổi dấu từ âm sang dương qua $x = 16$ nên $x_{CT} = 16$ ($y_{CT} = -2046$).",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Cực trị",
      "Hàm bậc 3"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Cho hàm số $y = x^3 - 27x^2 + 2$. Hàm số nghịch biến trên khoảng nào sau đây?",
    "options": [
      "A. $(0; 18)$",
      "B. $(-\\infty; 0)$",
      "C. $(18; +\\infty)$",
      "D. $(-18; 0)$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 54x = 3x(x - 18) < 0 \\Leftrightarrow 0 < x < 18$. Vậy hàm số nghịch biến trên $(0; 18)$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đạo hàm",
      "Tính đơn điệu"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Điểm cực tiểu của hàm số $y = x^3 - 30x^2 + 2$ là:",
    "options": [
      "A. $x = 0$",
      "B. $x = 20$",
      "C. $x = 10$",
      "D. $x = -20$"
    ],
    "correctOptionIndex": 1,
    "explanation": "Giải $y' = 3x(x - 20) = 0 \\Leftrightarrow x = 0$ hoặc $x = 20$. Đạo hàm đổi dấu từ âm sang dương qua $x = 20$ nên $x_{CT} = 20$ ($y_{CT} = -3998$).",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Cực trị",
      "Hàm bậc 3"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "choice",
    "level": "van_dung",
    "content": "Cho hàm số $y = x^3 - 33x^2 + 2$. Hàm số nghịch biến trên khoảng nào sau đây?",
    "options": [
      "A. $(0; 22)$",
      "B. $(-\\infty; 0)$",
      "C. $(22; +\\infty)$",
      "D. $(-22; 0)$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 66x = 3x(x - 22) < 0 \\Leftrightarrow 0 < x < 22$. Vậy hàm số nghịch biến trên $(0; 22)$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đạo hàm",
      "Tính đơn điệu"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "choice",
    "level": "van_dung",
    "content": "Điểm cực tiểu của hàm số $y = x^3 - 36x^2 + 2$ là:",
    "options": [
      "A. $x = 0$",
      "B. $x = 24$",
      "C. $x = 12$",
      "D. $x = -24$"
    ],
    "correctOptionIndex": 1,
    "explanation": "Giải $y' = 3x(x - 24) = 0 \\Leftrightarrow x = 0$ hoặc $x = 24$. Đạo hàm đổi dấu từ âm sang dương qua $x = 24$ nên $x_{CT} = 24$ ($y_{CT} = -6910$).",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Cực trị",
      "Hàm bậc 3"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 1: Tính đơn điệu và cực trị của hàm số**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 1: Tính đơn điệu và cực trị của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 1: Tính đơn điệu và cực trị của hàm số**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 1: Tính đơn điệu và cực trị của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 1: Tính đơn điệu và cực trị của hàm số**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 1: Tính đơn điệu và cực trị của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 1: Tính đơn điệu và cực trị của hàm số**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 1: Tính đơn điệu và cực trị của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 1: Tính đơn điệu và cực trị của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 1: Tính đơn điệu và cực trị của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 1: Tính đơn điệu và cực trị của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_01_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_01",
    "sourceType": "lesson",
    "topic": "Bài 1: Tính đơn điệu và cực trị của hàm số",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 1: Tính đơn điệu và cực trị của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị nhỏ nhất của hàm số $y = x^2 - 2x + 4$ trên đoạn $[0; 3]$ bằng:",
    "options": [
      "A. $3$",
      "B. $7$",
      "C. $1$",
      "D. $4$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y = (x - 1)^2 + 3 \\ge 3$ với mọi $x \\in [0; 3]$, dấu bằng xảy ra tại $x = 1 \\in [0; 3]$. Vậy $\\min y = 3$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "GTLN-GTNN",
      "Khảo sát"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị nhỏ nhất của hàm số $y = x^2 - 4x + 7$ trên đoạn $[0; 4]$ bằng:",
    "options": [
      "A. $3$",
      "B. $7$",
      "C. $2$",
      "D. $7$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y = (x - 2)^2 + 3 \\ge 3$ với mọi $x \\in [0; 4]$, dấu bằng xảy ra tại $x = 2 \\in [0; 4]$. Vậy $\\min y = 3$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "GTLN-GTNN",
      "Khảo sát"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị nhỏ nhất của hàm số $y = x^2 - 6x + 12$ trên đoạn $[0; 5]$ bằng:",
    "options": [
      "A. $3$",
      "B. $12$",
      "C. $3$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y = (x - 3)^2 + 3 \\ge 3$ với mọi $x \\in [0; 5]$, dấu bằng xảy ra tại $x = 3 \\in [0; 5]$. Vậy $\\min y = 3$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "GTLN-GTNN",
      "Khảo sát"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị nhỏ nhất của hàm số $y = x^2 - 8x + 19$ trên đoạn $[0; 6]$ bằng:",
    "options": [
      "A. $3$",
      "B. $19$",
      "C. $4$",
      "D. $19$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y = (x - 4)^2 + 3 \\ge 3$ với mọi $x \\in [0; 6]$, dấu bằng xảy ra tại $x = 4 \\in [0; 6]$. Vậy $\\min y = 3$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "GTLN-GTNN",
      "Khảo sát"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị nhỏ nhất của hàm số $y = x^2 - 10x + 28$ trên đoạn $[0; 7]$ bằng:",
    "options": [
      "A. $3$",
      "B. $28$",
      "C. $5$",
      "D. $28$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y = (x - 5)^2 + 3 \\ge 3$ với mọi $x \\in [0; 7]$, dấu bằng xảy ra tại $x = 5 \\in [0; 7]$. Vậy $\\min y = 3$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "GTLN-GTNN",
      "Khảo sát"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị nhỏ nhất của hàm số $y = x^2 - 12x + 39$ trên đoạn $[0; 8]$ bằng:",
    "options": [
      "A. $3$",
      "B. $39$",
      "C. $6$",
      "D. $39$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y = (x - 6)^2 + 3 \\ge 3$ với mọi $x \\in [0; 8]$, dấu bằng xảy ra tại $x = 6 \\in [0; 8]$. Vậy $\\min y = 3$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "GTLN-GTNN",
      "Khảo sát"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị nhỏ nhất của hàm số $y = x^2 - 14x + 52$ trên đoạn $[0; 9]$ bằng:",
    "options": [
      "A. $3$",
      "B. $52$",
      "C. $7$",
      "D. $52$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y = (x - 7)^2 + 3 \\ge 3$ với mọi $x \\in [0; 9]$, dấu bằng xảy ra tại $x = 7 \\in [0; 9]$. Vậy $\\min y = 3$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "GTLN-GTNN",
      "Khảo sát"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị nhỏ nhất của hàm số $y = x^2 - 16x + 67$ trên đoạn $[0; 10]$ bằng:",
    "options": [
      "A. $3$",
      "B. $67$",
      "C. $8$",
      "D. $67$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y = (x - 8)^2 + 3 \\ge 3$ với mọi $x \\in [0; 10]$, dấu bằng xảy ra tại $x = 8 \\in [0; 10]$. Vậy $\\min y = 3$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "GTLN-GTNN",
      "Khảo sát"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị nhỏ nhất của hàm số $y = x^2 - 18x + 84$ trên đoạn $[0; 11]$ bằng:",
    "options": [
      "A. $3$",
      "B. $84$",
      "C. $9$",
      "D. $84$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y = (x - 9)^2 + 3 \\ge 3$ với mọi $x \\in [0; 11]$, dấu bằng xảy ra tại $x = 9 \\in [0; 11]$. Vậy $\\min y = 3$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "GTLN-GTNN",
      "Khảo sát"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị nhỏ nhất của hàm số $y = x^2 - 20x + 103$ trên đoạn $[0; 12]$ bằng:",
    "options": [
      "A. $3$",
      "B. $103$",
      "C. $10$",
      "D. $103$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y = (x - 10)^2 + 3 \\ge 3$ với mọi $x \\in [0; 12]$, dấu bằng xảy ra tại $x = 10 \\in [0; 12]$. Vậy $\\min y = 3$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "GTLN-GTNN",
      "Khảo sát"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "choice",
    "level": "van_dung",
    "content": "Giá trị nhỏ nhất của hàm số $y = x^2 - 22x + 124$ trên đoạn $[0; 13]$ bằng:",
    "options": [
      "A. $3$",
      "B. $124$",
      "C. $11$",
      "D. $124$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y = (x - 11)^2 + 3 \\ge 3$ với mọi $x \\in [0; 13]$, dấu bằng xảy ra tại $x = 11 \\in [0; 13]$. Vậy $\\min y = 3$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "GTLN-GTNN",
      "Khảo sát"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "choice",
    "level": "van_dung",
    "content": "Giá trị nhỏ nhất của hàm số $y = x^2 - 24x + 147$ trên đoạn $[0; 14]$ bằng:",
    "options": [
      "A. $3$",
      "B. $147$",
      "C. $12$",
      "D. $147$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y = (x - 12)^2 + 3 \\ge 3$ với mọi $x \\in [0; 14]$, dấu bằng xảy ra tại $x = 12 \\in [0; 14]$. Vậy $\\min y = 3$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "GTLN-GTNN",
      "Khảo sát"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_02_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_02",
    "sourceType": "lesson",
    "topic": "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 2: Giá trị lớn nhất và giá trị nhỏ nhất của hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Đường tiệm cận ngang của đồ thị hàm số $y = \\frac{2x + 3}{x - 1}$ là:",
    "options": [
      "A. $y = 2$",
      "B. $y = 1$",
      "C. $x = 1$",
      "D. $y = -2$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $\\lim_{x \\to \\pm\\infty} \\frac{2x + 3}{x - 1} = 2$. Vậy tiệm cận ngang là $y = 2$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Tiệm cận ngang"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Đường tiệm cận đứng của đồ thị hàm số $y = \\frac{3x + 3}{x - 2}$ là:",
    "options": [
      "A. $x = -2$",
      "B. $x = 2$",
      "C. $y = 3$",
      "D. $x = 3$"
    ],
    "correctOptionIndex": 1,
    "explanation": "Nghiệm mẫu $x = 2$ không là nghiệm tử ($9 \\ne 0$). Vậy tiệm cận đứng là $x = 2$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Tiệm cận đứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Đường tiệm cận ngang của đồ thị hàm số $y = \\frac{4x + 3}{x - 3}$ là:",
    "options": [
      "A. $y = 4$",
      "B. $y = 3$",
      "C. $x = 3$",
      "D. $y = -4$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $\\lim_{x \\to \\pm\\infty} \\frac{4x + 3}{x - 3} = 4$. Vậy tiệm cận ngang là $y = 4$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Tiệm cận ngang"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Đường tiệm cận đứng của đồ thị hàm số $y = \\frac{5x + 3}{x - 4}$ là:",
    "options": [
      "A. $x = -4$",
      "B. $x = 4$",
      "C. $y = 5$",
      "D. $x = 5$"
    ],
    "correctOptionIndex": 1,
    "explanation": "Nghiệm mẫu $x = 4$ không là nghiệm tử ($23 \\ne 0$). Vậy tiệm cận đứng là $x = 4$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Tiệm cận đứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Đường tiệm cận ngang của đồ thị hàm số $y = \\frac{6x + 3}{x - 5}$ là:",
    "options": [
      "A. $y = 6$",
      "B. $y = 5$",
      "C. $x = 5$",
      "D. $y = -6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $\\lim_{x \\to \\pm\\infty} \\frac{6x + 3}{x - 5} = 6$. Vậy tiệm cận ngang là $y = 6$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Tiệm cận ngang"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Đường tiệm cận đứng của đồ thị hàm số $y = \\frac{7x + 3}{x - 6}$ là:",
    "options": [
      "A. $x = -6$",
      "B. $x = 6$",
      "C. $y = 7$",
      "D. $x = 7$"
    ],
    "correctOptionIndex": 1,
    "explanation": "Nghiệm mẫu $x = 6$ không là nghiệm tử ($45 \\ne 0$). Vậy tiệm cận đứng là $x = 6$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Tiệm cận đứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Đường tiệm cận ngang của đồ thị hàm số $y = \\frac{8x + 3}{x - 7}$ là:",
    "options": [
      "A. $y = 8$",
      "B. $y = 7$",
      "C. $x = 7$",
      "D. $y = -8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $\\lim_{x \\to \\pm\\infty} \\frac{8x + 3}{x - 7} = 8$. Vậy tiệm cận ngang là $y = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Tiệm cận ngang"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Đường tiệm cận đứng của đồ thị hàm số $y = \\frac{9x + 3}{x - 8}$ là:",
    "options": [
      "A. $x = -8$",
      "B. $x = 8$",
      "C. $y = 9$",
      "D. $x = 9$"
    ],
    "correctOptionIndex": 1,
    "explanation": "Nghiệm mẫu $x = 8$ không là nghiệm tử ($75 \\ne 0$). Vậy tiệm cận đứng là $x = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Tiệm cận đứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Đường tiệm cận ngang của đồ thị hàm số $y = \\frac{10x + 3}{x - 9}$ là:",
    "options": [
      "A. $y = 10$",
      "B. $y = 9$",
      "C. $x = 9$",
      "D. $y = -10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $\\lim_{x \\to \\pm\\infty} \\frac{10x + 3}{x - 9} = 10$. Vậy tiệm cận ngang là $y = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Tiệm cận ngang"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Đường tiệm cận đứng của đồ thị hàm số $y = \\frac{11x + 3}{x - 10}$ là:",
    "options": [
      "A. $x = -10$",
      "B. $x = 10$",
      "C. $y = 11$",
      "D. $x = 11$"
    ],
    "correctOptionIndex": 1,
    "explanation": "Nghiệm mẫu $x = 10$ không là nghiệm tử ($113 \\ne 0$). Vậy tiệm cận đứng là $x = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Tiệm cận đứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "choice",
    "level": "van_dung",
    "content": "Đường tiệm cận ngang của đồ thị hàm số $y = \\frac{12x + 3}{x - 11}$ là:",
    "options": [
      "A. $y = 12$",
      "B. $y = 11$",
      "C. $x = 11$",
      "D. $y = -12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $\\lim_{x \\to \\pm\\infty} \\frac{12x + 3}{x - 11} = 12$. Vậy tiệm cận ngang là $y = 12$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Tiệm cận ngang"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "choice",
    "level": "van_dung",
    "content": "Đường tiệm cận đứng của đồ thị hàm số $y = \\frac{13x + 3}{x - 12}$ là:",
    "options": [
      "A. $x = -12$",
      "B. $x = 12$",
      "C. $y = 13$",
      "D. $x = 13$"
    ],
    "correctOptionIndex": 1,
    "explanation": "Nghiệm mẫu $x = 12$ không là nghiệm tử ($159 \\ne 0$). Vậy tiệm cận đứng là $x = 12$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Tiệm cận đứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_03_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_03",
    "sourceType": "lesson",
    "topic": "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 3: Đường tiệm cận của đồ thị hàm số (Đứng, Ngang, Xiên)"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 3x^2 + 5$ bằng:",
    "options": [
      "A. $1$",
      "B. $-1$",
      "C. $3$",
      "D. $2$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 6x$, $y'' = 6x - 6 = 0 \\Leftrightarrow x = 1$. Vậy tâm đối xứng là $I(1; 3)$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 6x^2 + 5$ bằng:",
    "options": [
      "A. $2$",
      "B. $-2$",
      "C. $6$",
      "D. $4$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 12x$, $y'' = 6x - 12 = 0 \\Leftrightarrow x = 2$. Vậy tâm đối xứng là $I(2; -11)$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 9x^2 + 5$ bằng:",
    "options": [
      "A. $3$",
      "B. $-3$",
      "C. $9$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 18x$, $y'' = 6x - 18 = 0 \\Leftrightarrow x = 3$. Vậy tâm đối xứng là $I(3; -49)$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 12x^2 + 5$ bằng:",
    "options": [
      "A. $4$",
      "B. $-4$",
      "C. $12$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 24x$, $y'' = 6x - 24 = 0 \\Leftrightarrow x = 4$. Vậy tâm đối xứng là $I(4; -123)$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 15x^2 + 5$ bằng:",
    "options": [
      "A. $5$",
      "B. $-5$",
      "C. $15$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 30x$, $y'' = 6x - 30 = 0 \\Leftrightarrow x = 5$. Vậy tâm đối xứng là $I(5; -245)$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 18x^2 + 5$ bằng:",
    "options": [
      "A. $6$",
      "B. $-6$",
      "C. $18$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 36x$, $y'' = 6x - 36 = 0 \\Leftrightarrow x = 6$. Vậy tâm đối xứng là $I(6; -427)$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 21x^2 + 5$ bằng:",
    "options": [
      "A. $7$",
      "B. $-7$",
      "C. $21$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 42x$, $y'' = 6x - 42 = 0 \\Leftrightarrow x = 7$. Vậy tâm đối xứng là $I(7; -681)$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 24x^2 + 5$ bằng:",
    "options": [
      "A. $8$",
      "B. $-8$",
      "C. $24$",
      "D. $16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 48x$, $y'' = 6x - 48 = 0 \\Leftrightarrow x = 8$. Vậy tâm đối xứng là $I(8; -1019)$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 27x^2 + 5$ bằng:",
    "options": [
      "A. $9$",
      "B. $-9$",
      "C. $27$",
      "D. $18$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 54x$, $y'' = 6x - 54 = 0 \\Leftrightarrow x = 9$. Vậy tâm đối xứng là $I(9; -1453)$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 30x^2 + 5$ bằng:",
    "options": [
      "A. $10$",
      "B. $-10$",
      "C. $30$",
      "D. $20$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 60x$, $y'' = 6x - 60 = 0 \\Leftrightarrow x = 10$. Vậy tâm đối xứng là $I(10; -1995)$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "choice",
    "level": "van_dung",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 33x^2 + 5$ bằng:",
    "options": [
      "A. $11$",
      "B. $-11$",
      "C. $33$",
      "D. $22$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 66x$, $y'' = 6x - 66 = 0 \\Leftrightarrow x = 11$. Vậy tâm đối xứng là $I(11; -2657)$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "choice",
    "level": "van_dung",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 36x^2 + 5$ bằng:",
    "options": [
      "A. $12$",
      "B. $-12$",
      "C. $36$",
      "D. $24$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 72x$, $y'' = 6x - 72 = 0 \\Leftrightarrow x = 12$. Vậy tâm đối xứng là $I(12; -3451)$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_04_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_04",
    "sourceType": "lesson",
    "topic": "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 4: Khảo sát sự biến thiên và vẽ đồ thị hàm số"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 3x^2 + 5$ bằng:",
    "options": [
      "A. $1$",
      "B. $-1$",
      "C. $3$",
      "D. $2$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 6x$, $y'' = 6x - 6 = 0 \\Leftrightarrow x = 1$. Vậy tâm đối xứng là $I(1; 3)$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 6x^2 + 5$ bằng:",
    "options": [
      "A. $2$",
      "B. $-2$",
      "C. $6$",
      "D. $4$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 12x$, $y'' = 6x - 12 = 0 \\Leftrightarrow x = 2$. Vậy tâm đối xứng là $I(2; -11)$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 9x^2 + 5$ bằng:",
    "options": [
      "A. $3$",
      "B. $-3$",
      "C. $9$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 18x$, $y'' = 6x - 18 = 0 \\Leftrightarrow x = 3$. Vậy tâm đối xứng là $I(3; -49)$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 12x^2 + 5$ bằng:",
    "options": [
      "A. $4$",
      "B. $-4$",
      "C. $12$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 24x$, $y'' = 6x - 24 = 0 \\Leftrightarrow x = 4$. Vậy tâm đối xứng là $I(4; -123)$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 15x^2 + 5$ bằng:",
    "options": [
      "A. $5$",
      "B. $-5$",
      "C. $15$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 30x$, $y'' = 6x - 30 = 0 \\Leftrightarrow x = 5$. Vậy tâm đối xứng là $I(5; -245)$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 18x^2 + 5$ bằng:",
    "options": [
      "A. $6$",
      "B. $-6$",
      "C. $18$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 36x$, $y'' = 6x - 36 = 0 \\Leftrightarrow x = 6$. Vậy tâm đối xứng là $I(6; -427)$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 21x^2 + 5$ bằng:",
    "options": [
      "A. $7$",
      "B. $-7$",
      "C. $21$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 42x$, $y'' = 6x - 42 = 0 \\Leftrightarrow x = 7$. Vậy tâm đối xứng là $I(7; -681)$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 24x^2 + 5$ bằng:",
    "options": [
      "A. $8$",
      "B. $-8$",
      "C. $24$",
      "D. $16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 48x$, $y'' = 6x - 48 = 0 \\Leftrightarrow x = 8$. Vậy tâm đối xứng là $I(8; -1019)$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 27x^2 + 5$ bằng:",
    "options": [
      "A. $9$",
      "B. $-9$",
      "C. $27$",
      "D. $18$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 54x$, $y'' = 6x - 54 = 0 \\Leftrightarrow x = 9$. Vậy tâm đối xứng là $I(9; -1453)$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 30x^2 + 5$ bằng:",
    "options": [
      "A. $10$",
      "B. $-10$",
      "C. $30$",
      "D. $20$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 60x$, $y'' = 6x - 60 = 0 \\Leftrightarrow x = 10$. Vậy tâm đối xứng là $I(10; -1995)$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "choice",
    "level": "van_dung",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 33x^2 + 5$ bằng:",
    "options": [
      "A. $11$",
      "B. $-11$",
      "C. $33$",
      "D. $22$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 66x$, $y'' = 6x - 66 = 0 \\Leftrightarrow x = 11$. Vậy tâm đối xứng là $I(11; -2657)$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "choice",
    "level": "van_dung",
    "content": "Hoành độ tâm đối xứng của đồ thị hàm số $y = x^3 - 36x^2 + 5$ bằng:",
    "options": [
      "A. $12$",
      "B. $-12$",
      "C. $36$",
      "D. $24$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $y' = 3x^2 - 72x$, $y'' = 6x - 72 = 0 \\Leftrightarrow x = 12$. Vậy tâm đối xứng là $I(12; -3451)$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Đồ thị hàm số",
      "Tâm đối xứng"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị"
    ]
  },
  {
    "id": "Q_BG_TOAN_KSHS_05_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": "BG_TOAN_KSHS_05",
    "sourceType": "lesson",
    "topic": "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 5: Ứng dụng đạo hàm giải quyết bài toán thực tế & Biến đổi đồ thị"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (1; 2; -1)$ và $\\vec{b} = (1; -1; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-4$",
      "B. $-2$",
      "C. $4$",
      "D. $-8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 1\\cdot 1 + 2\\cdot(-1) + (-1)\\cdot 3 = -4$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (2; 2; -1)$ và $\\vec{b} = (1; -2; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-5$",
      "B. $-3$",
      "C. $5$",
      "D. $-9$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 2\\cdot 1 + 2\\cdot(-2) + (-1)\\cdot 3 = -5$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (3; 2; -1)$ và $\\vec{b} = (1; -3; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-6$",
      "B. $-4$",
      "C. $6$",
      "D. $-10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 3\\cdot 1 + 2\\cdot(-3) + (-1)\\cdot 3 = -6$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (4; 2; -1)$ và $\\vec{b} = (1; -4; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-7$",
      "B. $-5$",
      "C. $7$",
      "D. $-11$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 4\\cdot 1 + 2\\cdot(-4) + (-1)\\cdot 3 = -7$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (5; 2; -1)$ và $\\vec{b} = (1; -5; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-8$",
      "B. $-6$",
      "C. $8$",
      "D. $-12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 5\\cdot 1 + 2\\cdot(-5) + (-1)\\cdot 3 = -8$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (6; 2; -1)$ và $\\vec{b} = (1; -6; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-9$",
      "B. $-7$",
      "C. $9$",
      "D. $-13$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 6\\cdot 1 + 2\\cdot(-6) + (-1)\\cdot 3 = -9$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (7; 2; -1)$ và $\\vec{b} = (1; -7; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-10$",
      "B. $-8$",
      "C. $10$",
      "D. $-14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 7\\cdot 1 + 2\\cdot(-7) + (-1)\\cdot 3 = -10$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (8; 2; -1)$ và $\\vec{b} = (1; -8; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-11$",
      "B. $-9$",
      "C. $11$",
      "D. $-15$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 8\\cdot 1 + 2\\cdot(-8) + (-1)\\cdot 3 = -11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (9; 2; -1)$ và $\\vec{b} = (1; -9; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-12$",
      "B. $-10$",
      "C. $12$",
      "D. $-16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 9\\cdot 1 + 2\\cdot(-9) + (-1)\\cdot 3 = -12$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (10; 2; -1)$ và $\\vec{b} = (1; -10; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-13$",
      "B. $-11$",
      "C. $13$",
      "D. $-17$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 10\\cdot 1 + 2\\cdot(-10) + (-1)\\cdot 3 = -13$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (11; 2; -1)$ và $\\vec{b} = (1; -11; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-14$",
      "B. $-12$",
      "C. $14$",
      "D. $-18$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 11\\cdot 1 + 2\\cdot(-11) + (-1)\\cdot 3 = -14$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (12; 2; -1)$ và $\\vec{b} = (1; -12; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-15$",
      "B. $-13$",
      "C. $15$",
      "D. $-19$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 12\\cdot 1 + 2\\cdot(-12) + (-1)\\cdot 3 = -15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 6: Vectơ trong không gian và Các phép toán vectơ**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 6: Vectơ trong không gian và Các phép toán vectơ"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 6: Vectơ trong không gian và Các phép toán vectơ**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 6: Vectơ trong không gian và Các phép toán vectơ"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 6: Vectơ trong không gian và Các phép toán vectơ**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 6: Vectơ trong không gian và Các phép toán vectơ"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 6: Vectơ trong không gian và Các phép toán vectơ**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 6: Vectơ trong không gian và Các phép toán vectơ"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 6: Vectơ trong không gian và Các phép toán vectơ"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 6: Vectơ trong không gian và Các phép toán vectơ"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 6: Vectơ trong không gian và Các phép toán vectơ"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_01_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_01",
    "sourceType": "lesson",
    "topic": "Bài 6: Vectơ trong không gian và Các phép toán vectơ",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 6: Vectơ trong không gian và Các phép toán vectơ"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (1; 2; -1)$ và $\\vec{b} = (1; -1; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-4$",
      "B. $-2$",
      "C. $4$",
      "D. $-8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 1\\cdot 1 + 2\\cdot(-1) + (-1)\\cdot 3 = -4$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (2; 2; -1)$ và $\\vec{b} = (1; -2; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-5$",
      "B. $-3$",
      "C. $5$",
      "D. $-9$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 2\\cdot 1 + 2\\cdot(-2) + (-1)\\cdot 3 = -5$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (3; 2; -1)$ và $\\vec{b} = (1; -3; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-6$",
      "B. $-4$",
      "C. $6$",
      "D. $-10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 3\\cdot 1 + 2\\cdot(-3) + (-1)\\cdot 3 = -6$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (4; 2; -1)$ và $\\vec{b} = (1; -4; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-7$",
      "B. $-5$",
      "C. $7$",
      "D. $-11$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 4\\cdot 1 + 2\\cdot(-4) + (-1)\\cdot 3 = -7$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (5; 2; -1)$ và $\\vec{b} = (1; -5; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-8$",
      "B. $-6$",
      "C. $8$",
      "D. $-12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 5\\cdot 1 + 2\\cdot(-5) + (-1)\\cdot 3 = -8$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (6; 2; -1)$ và $\\vec{b} = (1; -6; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-9$",
      "B. $-7$",
      "C. $9$",
      "D. $-13$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 6\\cdot 1 + 2\\cdot(-6) + (-1)\\cdot 3 = -9$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (7; 2; -1)$ và $\\vec{b} = (1; -7; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-10$",
      "B. $-8$",
      "C. $10$",
      "D. $-14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 7\\cdot 1 + 2\\cdot(-7) + (-1)\\cdot 3 = -10$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (8; 2; -1)$ và $\\vec{b} = (1; -8; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-11$",
      "B. $-9$",
      "C. $11$",
      "D. $-15$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 8\\cdot 1 + 2\\cdot(-8) + (-1)\\cdot 3 = -11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (9; 2; -1)$ và $\\vec{b} = (1; -9; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-12$",
      "B. $-10$",
      "C. $12$",
      "D. $-16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 9\\cdot 1 + 2\\cdot(-9) + (-1)\\cdot 3 = -12$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (10; 2; -1)$ và $\\vec{b} = (1; -10; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-13$",
      "B. $-11$",
      "C. $13$",
      "D. $-17$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 10\\cdot 1 + 2\\cdot(-10) + (-1)\\cdot 3 = -13$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (11; 2; -1)$ và $\\vec{b} = (1; -11; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-14$",
      "B. $-12$",
      "C. $14$",
      "D. $-18$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 11\\cdot 1 + 2\\cdot(-11) + (-1)\\cdot 3 = -14$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (12; 2; -1)$ và $\\vec{b} = (1; -12; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-15$",
      "B. $-13$",
      "C. $15$",
      "D. $-19$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 12\\cdot 1 + 2\\cdot(-12) + (-1)\\cdot 3 = -15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 7: Hệ trục tọa độ trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 7: Hệ trục tọa độ trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 7: Hệ trục tọa độ trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 7: Hệ trục tọa độ trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 7: Hệ trục tọa độ trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 7: Hệ trục tọa độ trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 7: Hệ trục tọa độ trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 7: Hệ trục tọa độ trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 7: Hệ trục tọa độ trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 7: Hệ trục tọa độ trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 7: Hệ trục tọa độ trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_02_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_02",
    "sourceType": "lesson",
    "topic": "Bài 7: Hệ trục tọa độ trong không gian Oxyz",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 7: Hệ trục tọa độ trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (1; 2; -1)$ và $\\vec{b} = (1; -1; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-4$",
      "B. $-2$",
      "C. $4$",
      "D. $-8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 1\\cdot 1 + 2\\cdot(-1) + (-1)\\cdot 3 = -4$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (2; 2; -1)$ và $\\vec{b} = (1; -2; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-5$",
      "B. $-3$",
      "C. $5$",
      "D. $-9$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 2\\cdot 1 + 2\\cdot(-2) + (-1)\\cdot 3 = -5$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (3; 2; -1)$ và $\\vec{b} = (1; -3; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-6$",
      "B. $-4$",
      "C. $6$",
      "D. $-10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 3\\cdot 1 + 2\\cdot(-3) + (-1)\\cdot 3 = -6$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (4; 2; -1)$ và $\\vec{b} = (1; -4; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-7$",
      "B. $-5$",
      "C. $7$",
      "D. $-11$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 4\\cdot 1 + 2\\cdot(-4) + (-1)\\cdot 3 = -7$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (5; 2; -1)$ và $\\vec{b} = (1; -5; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-8$",
      "B. $-6$",
      "C. $8$",
      "D. $-12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 5\\cdot 1 + 2\\cdot(-5) + (-1)\\cdot 3 = -8$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (6; 2; -1)$ và $\\vec{b} = (1; -6; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-9$",
      "B. $-7$",
      "C. $9$",
      "D. $-13$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 6\\cdot 1 + 2\\cdot(-6) + (-1)\\cdot 3 = -9$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (7; 2; -1)$ và $\\vec{b} = (1; -7; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-10$",
      "B. $-8$",
      "C. $10$",
      "D. $-14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 7\\cdot 1 + 2\\cdot(-7) + (-1)\\cdot 3 = -10$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (8; 2; -1)$ và $\\vec{b} = (1; -8; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-11$",
      "B. $-9$",
      "C. $11$",
      "D. $-15$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 8\\cdot 1 + 2\\cdot(-8) + (-1)\\cdot 3 = -11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (9; 2; -1)$ và $\\vec{b} = (1; -9; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-12$",
      "B. $-10$",
      "C. $12$",
      "D. $-16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 9\\cdot 1 + 2\\cdot(-9) + (-1)\\cdot 3 = -12$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (10; 2; -1)$ và $\\vec{b} = (1; -10; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-13$",
      "B. $-11$",
      "C. $13$",
      "D. $-17$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 10\\cdot 1 + 2\\cdot(-10) + (-1)\\cdot 3 = -13$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (11; 2; -1)$ và $\\vec{b} = (1; -11; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-14$",
      "B. $-12$",
      "C. $14$",
      "D. $-18$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 11\\cdot 1 + 2\\cdot(-11) + (-1)\\cdot 3 = -14$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, cho $\\vec{a} = (12; 2; -1)$ và $\\vec{b} = (1; -12; 3)$. Tích vô hướng $\\vec{a}\\cdot\\vec{b}$ bằng:",
    "options": [
      "A. $-15$",
      "B. $-13$",
      "C. $15$",
      "D. $-19$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$\\vec{a}\\cdot\\vec{b} = 12\\cdot 1 + 2\\cdot(-12) + (-1)\\cdot 3 = -15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vectơ Oxyz",
      "Tích vô hướng"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt"
    ]
  },
  {
    "id": "Q_BG_TOAN_HHKG_03_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": "BG_TOAN_HHKG_03",
    "sourceType": "lesson",
    "topic": "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 8: Biểu thức tọa độ các phép toán vectơ, Tích có hướng & Tâm đặc biệt"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[10; 20)$ và nhóm cuối cùng là $[40; 50)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 50 - 10 = 40$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[20; 30)$ và nhóm cuối cùng là $[50; 60)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $20$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 60 - 20 = 40$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[30; 40)$ và nhóm cuối cùng là $[60; 70)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $30$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 70 - 30 = 40$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[40; 50)$ và nhóm cuối cùng là $[70; 80)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $40$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 80 - 40 = 40$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[50; 60)$ và nhóm cuối cùng là $[80; 90)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $50$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 90 - 50 = 40$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[60; 70)$ và nhóm cuối cùng là $[90; 100)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $60$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 100 - 60 = 40$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[70; 80)$ và nhóm cuối cùng là $[100; 110)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $70$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 110 - 70 = 40$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[80; 90)$ và nhóm cuối cùng là $[110; 120)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $80$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 120 - 80 = 40$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[90; 100)$ và nhóm cuối cùng là $[120; 130)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $90$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 130 - 90 = 40$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[100; 110)$ và nhóm cuối cùng là $[130; 140)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $100$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 140 - 100 = 40$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "van_dung",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[110; 120)$ và nhóm cuối cùng là $[140; 150)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $110$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 150 - 110 = 40$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "van_dung",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[120; 130)$ và nhóm cuối cùng là $[150; 160)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $120$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 160 - 120 = 40$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_01_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_01",
    "sourceType": "lesson",
    "topic": "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 9: Khoảng biến thiên và Khoảng tứ phân vị mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[10; 20)$ và nhóm cuối cùng là $[40; 50)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 50 - 10 = 40$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[20; 30)$ và nhóm cuối cùng là $[50; 60)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $20$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 60 - 20 = 40$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[30; 40)$ và nhóm cuối cùng là $[60; 70)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $30$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 70 - 30 = 40$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[40; 50)$ và nhóm cuối cùng là $[70; 80)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $40$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 80 - 40 = 40$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[50; 60)$ và nhóm cuối cùng là $[80; 90)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $50$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 90 - 50 = 40$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[60; 70)$ và nhóm cuối cùng là $[90; 100)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $60$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 100 - 60 = 40$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[70; 80)$ và nhóm cuối cùng là $[100; 110)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $70$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 110 - 70 = 40$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[80; 90)$ và nhóm cuối cùng là $[110; 120)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $80$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 120 - 80 = 40$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[90; 100)$ và nhóm cuối cùng là $[120; 130)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $90$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 130 - 90 = 40$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[100; 110)$ và nhóm cuối cùng là $[130; 140)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $100$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 140 - 100 = 40$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "van_dung",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[110; 120)$ và nhóm cuối cùng là $[140; 150)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $110$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 150 - 110 = 40$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "choice",
    "level": "van_dung",
    "content": "Một mẫu số liệu ghép nhóm có nhóm đầu tiên là $[120; 130)$ và nhóm cuối cùng là $[150; 160)$ (đều có tần số khác 0). Khoảng biến thiên $R$ của mẫu số liệu bằng:",
    "options": [
      "A. $40$",
      "B. $30$",
      "C. $50$",
      "D. $120$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Khoảng biến thiên $R = a_{k+1} - a_1 = 160 - 120 = 40$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Thống kê ghép nhóm",
      "Khoảng biến thiên"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_TK_02_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": "BG_TOAN_TK_02",
    "sourceType": "lesson",
    "topic": "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 10: Phương sai và Độ lệch chuẩn của mẫu số liệu ghép nhóm"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (2x + 1)\\,dx$ bằng:",
    "options": [
      "A. $2$",
      "B. $2$",
      "C. $1$",
      "D. $4$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[1x^2 + x\\right]_0^1 = (1 + 1) - 0 = 2$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (4x + 1)\\,dx$ bằng:",
    "options": [
      "A. $3$",
      "B. $4$",
      "C. $2$",
      "D. $5$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[2x^2 + x\\right]_0^1 = (2 + 1) - 0 = 3$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (6x + 1)\\,dx$ bằng:",
    "options": [
      "A. $4$",
      "B. $6$",
      "C. $3$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[3x^2 + x\\right]_0^1 = (3 + 1) - 0 = 4$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (8x + 1)\\,dx$ bằng:",
    "options": [
      "A. $5$",
      "B. $8$",
      "C. $4$",
      "D. $7$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[4x^2 + x\\right]_0^1 = (4 + 1) - 0 = 5$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (10x + 1)\\,dx$ bằng:",
    "options": [
      "A. $6$",
      "B. $10$",
      "C. $5$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[5x^2 + x\\right]_0^1 = (5 + 1) - 0 = 6$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (12x + 1)\\,dx$ bằng:",
    "options": [
      "A. $7$",
      "B. $12$",
      "C. $6$",
      "D. $9$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[6x^2 + x\\right]_0^1 = (6 + 1) - 0 = 7$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị của tích phân $I = \\int_0^1 (14x + 1)\\,dx$ bằng:",
    "options": [
      "A. $8$",
      "B. $14$",
      "C. $7$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[7x^2 + x\\right]_0^1 = (7 + 1) - 0 = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị của tích phân $I = \\int_0^1 (16x + 1)\\,dx$ bằng:",
    "options": [
      "A. $9$",
      "B. $16$",
      "C. $8$",
      "D. $11$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[8x^2 + x\\right]_0^1 = (8 + 1) - 0 = 9$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị của tích phân $I = \\int_0^1 (18x + 1)\\,dx$ bằng:",
    "options": [
      "A. $10$",
      "B. $18$",
      "C. $9$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[9x^2 + x\\right]_0^1 = (9 + 1) - 0 = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị của tích phân $I = \\int_0^1 (20x + 1)\\,dx$ bằng:",
    "options": [
      "A. $11$",
      "B. $20$",
      "C. $10$",
      "D. $13$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[10x^2 + x\\right]_0^1 = (10 + 1) - 0 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "choice",
    "level": "van_dung",
    "content": "Giá trị của tích phân $I = \\int_0^1 (22x + 1)\\,dx$ bằng:",
    "options": [
      "A. $12$",
      "B. $22$",
      "C. $11$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[11x^2 + x\\right]_0^1 = (11 + 1) - 0 = 12$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "choice",
    "level": "van_dung",
    "content": "Giá trị của tích phân $I = \\int_0^1 (24x + 1)\\,dx$ bằng:",
    "options": [
      "A. $13$",
      "B. $24$",
      "C. $12$",
      "D. $15$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[12x^2 + x\\right]_0^1 = (12 + 1) - 0 = 13$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_01_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_01",
    "sourceType": "lesson",
    "topic": "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 11: Nguyên hàm và các phương pháp tìm nguyên hàm"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (2x + 1)\\,dx$ bằng:",
    "options": [
      "A. $2$",
      "B. $2$",
      "C. $1$",
      "D. $4$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[1x^2 + x\\right]_0^1 = (1 + 1) - 0 = 2$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (4x + 1)\\,dx$ bằng:",
    "options": [
      "A. $3$",
      "B. $4$",
      "C. $2$",
      "D. $5$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[2x^2 + x\\right]_0^1 = (2 + 1) - 0 = 3$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (6x + 1)\\,dx$ bằng:",
    "options": [
      "A. $4$",
      "B. $6$",
      "C. $3$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[3x^2 + x\\right]_0^1 = (3 + 1) - 0 = 4$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (8x + 1)\\,dx$ bằng:",
    "options": [
      "A. $5$",
      "B. $8$",
      "C. $4$",
      "D. $7$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[4x^2 + x\\right]_0^1 = (4 + 1) - 0 = 5$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (10x + 1)\\,dx$ bằng:",
    "options": [
      "A. $6$",
      "B. $10$",
      "C. $5$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[5x^2 + x\\right]_0^1 = (5 + 1) - 0 = 6$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (12x + 1)\\,dx$ bằng:",
    "options": [
      "A. $7$",
      "B. $12$",
      "C. $6$",
      "D. $9$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[6x^2 + x\\right]_0^1 = (6 + 1) - 0 = 7$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị của tích phân $I = \\int_0^1 (14x + 1)\\,dx$ bằng:",
    "options": [
      "A. $8$",
      "B. $14$",
      "C. $7$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[7x^2 + x\\right]_0^1 = (7 + 1) - 0 = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị của tích phân $I = \\int_0^1 (16x + 1)\\,dx$ bằng:",
    "options": [
      "A. $9$",
      "B. $16$",
      "C. $8$",
      "D. $11$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[8x^2 + x\\right]_0^1 = (8 + 1) - 0 = 9$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị của tích phân $I = \\int_0^1 (18x + 1)\\,dx$ bằng:",
    "options": [
      "A. $10$",
      "B. $18$",
      "C. $9$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[9x^2 + x\\right]_0^1 = (9 + 1) - 0 = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị của tích phân $I = \\int_0^1 (20x + 1)\\,dx$ bằng:",
    "options": [
      "A. $11$",
      "B. $20$",
      "C. $10$",
      "D. $13$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[10x^2 + x\\right]_0^1 = (10 + 1) - 0 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "choice",
    "level": "van_dung",
    "content": "Giá trị của tích phân $I = \\int_0^1 (22x + 1)\\,dx$ bằng:",
    "options": [
      "A. $12$",
      "B. $22$",
      "C. $11$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[11x^2 + x\\right]_0^1 = (11 + 1) - 0 = 12$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "choice",
    "level": "van_dung",
    "content": "Giá trị của tích phân $I = \\int_0^1 (24x + 1)\\,dx$ bằng:",
    "options": [
      "A. $13$",
      "B. $24$",
      "C. $12$",
      "D. $15$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[12x^2 + x\\right]_0^1 = (12 + 1) - 0 = 13$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 12: Tích phân và tính chất tích phân xác định**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 12: Tích phân và tính chất tích phân xác định"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 12: Tích phân và tính chất tích phân xác định**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 12: Tích phân và tính chất tích phân xác định"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 12: Tích phân và tính chất tích phân xác định**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 12: Tích phân và tính chất tích phân xác định"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 12: Tích phân và tính chất tích phân xác định**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 12: Tích phân và tính chất tích phân xác định"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 12: Tích phân và tính chất tích phân xác định"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 12: Tích phân và tính chất tích phân xác định"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 12: Tích phân và tính chất tích phân xác định"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_02_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_02",
    "sourceType": "lesson",
    "topic": "Bài 12: Tích phân và tính chất tích phân xác định",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 12: Tích phân và tính chất tích phân xác định"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (2x + 1)\\,dx$ bằng:",
    "options": [
      "A. $2$",
      "B. $2$",
      "C. $1$",
      "D. $4$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[1x^2 + x\\right]_0^1 = (1 + 1) - 0 = 2$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (4x + 1)\\,dx$ bằng:",
    "options": [
      "A. $3$",
      "B. $4$",
      "C. $2$",
      "D. $5$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[2x^2 + x\\right]_0^1 = (2 + 1) - 0 = 3$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (6x + 1)\\,dx$ bằng:",
    "options": [
      "A. $4$",
      "B. $6$",
      "C. $3$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[3x^2 + x\\right]_0^1 = (3 + 1) - 0 = 4$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (8x + 1)\\,dx$ bằng:",
    "options": [
      "A. $5$",
      "B. $8$",
      "C. $4$",
      "D. $7$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[4x^2 + x\\right]_0^1 = (4 + 1) - 0 = 5$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (10x + 1)\\,dx$ bằng:",
    "options": [
      "A. $6$",
      "B. $10$",
      "C. $5$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[5x^2 + x\\right]_0^1 = (5 + 1) - 0 = 6$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Giá trị của tích phân $I = \\int_0^1 (12x + 1)\\,dx$ bằng:",
    "options": [
      "A. $7$",
      "B. $12$",
      "C. $6$",
      "D. $9$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[6x^2 + x\\right]_0^1 = (6 + 1) - 0 = 7$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị của tích phân $I = \\int_0^1 (14x + 1)\\,dx$ bằng:",
    "options": [
      "A. $8$",
      "B. $14$",
      "C. $7$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[7x^2 + x\\right]_0^1 = (7 + 1) - 0 = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị của tích phân $I = \\int_0^1 (16x + 1)\\,dx$ bằng:",
    "options": [
      "A. $9$",
      "B. $16$",
      "C. $8$",
      "D. $11$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[8x^2 + x\\right]_0^1 = (8 + 1) - 0 = 9$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị của tích phân $I = \\int_0^1 (18x + 1)\\,dx$ bằng:",
    "options": [
      "A. $10$",
      "B. $18$",
      "C. $9$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[9x^2 + x\\right]_0^1 = (9 + 1) - 0 = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Giá trị của tích phân $I = \\int_0^1 (20x + 1)\\,dx$ bằng:",
    "options": [
      "A. $11$",
      "B. $20$",
      "C. $10$",
      "D. $13$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[10x^2 + x\\right]_0^1 = (10 + 1) - 0 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "choice",
    "level": "van_dung",
    "content": "Giá trị của tích phân $I = \\int_0^1 (22x + 1)\\,dx$ bằng:",
    "options": [
      "A. $12$",
      "B. $22$",
      "C. $11$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[11x^2 + x\\right]_0^1 = (11 + 1) - 0 = 12$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "choice",
    "level": "van_dung",
    "content": "Giá trị của tích phân $I = \\int_0^1 (24x + 1)\\,dx$ bằng:",
    "options": [
      "A. $13$",
      "B. $24$",
      "C. $12$",
      "D. $15$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$I = \\left[12x^2 + x\\right]_0^1 = (12 + 1) - 0 = 13$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nguyên hàm",
      "Tích phân"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)"
    ]
  },
  {
    "id": "Q_BG_TOAN_NT_03_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": "BG_TOAN_NT_03",
    "sourceType": "lesson",
    "topic": "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 13: Ứng dụng hình học của Tích phân (Diện tích & Thể tích)"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 3 = 0$ bằng:",
    "options": [
      "A. $1$",
      "B. $3$",
      "C. $2$",
      "D. $2$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-3|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{3}{3} = 1$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 6 = 0$ bằng:",
    "options": [
      "A. $2$",
      "B. $6$",
      "C. $3$",
      "D. $4$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-6|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{6}{3} = 2$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 9 = 0$ bằng:",
    "options": [
      "A. $3$",
      "B. $9$",
      "C. $4$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-9|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{9}{3} = 3$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 12 = 0$ bằng:",
    "options": [
      "A. $4$",
      "B. $12$",
      "C. $5$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-12|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{12}{3} = 4$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 15 = 0$ bằng:",
    "options": [
      "A. $5$",
      "B. $15$",
      "C. $6$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-15|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{15}{3} = 5$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 18 = 0$ bằng:",
    "options": [
      "A. $6$",
      "B. $18$",
      "C. $7$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-18|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{18}{3} = 6$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 21 = 0$ bằng:",
    "options": [
      "A. $7$",
      "B. $21$",
      "C. $8$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-21|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{21}{3} = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 24 = 0$ bằng:",
    "options": [
      "A. $8$",
      "B. $24$",
      "C. $9$",
      "D. $16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-24|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{24}{3} = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 27 = 0$ bằng:",
    "options": [
      "A. $9$",
      "B. $27$",
      "C. $10$",
      "D. $18$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-27|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{27}{3} = 9$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 30 = 0$ bằng:",
    "options": [
      "A. $10$",
      "B. $30$",
      "C. $11$",
      "D. $20$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-30|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{30}{3} = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 33 = 0$ bằng:",
    "options": [
      "A. $11$",
      "B. $33$",
      "C. $12$",
      "D. $22$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-33|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{33}{3} = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 36 = 0$ bằng:",
    "options": [
      "A. $12$",
      "B. $36$",
      "C. $13$",
      "D. $24$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-36|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{36}{3} = 12$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 14: Phương trình mặt phẳng trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 14: Phương trình mặt phẳng trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 14: Phương trình mặt phẳng trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 14: Phương trình mặt phẳng trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 14: Phương trình mặt phẳng trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 14: Phương trình mặt phẳng trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 14: Phương trình mặt phẳng trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 14: Phương trình mặt phẳng trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 14: Phương trình mặt phẳng trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 14: Phương trình mặt phẳng trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 14: Phương trình mặt phẳng trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_01_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_01",
    "sourceType": "lesson",
    "topic": "Bài 14: Phương trình mặt phẳng trong không gian Oxyz",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 14: Phương trình mặt phẳng trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 3 = 0$ bằng:",
    "options": [
      "A. $1$",
      "B. $3$",
      "C. $2$",
      "D. $2$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-3|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{3}{3} = 1$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 6 = 0$ bằng:",
    "options": [
      "A. $2$",
      "B. $6$",
      "C. $3$",
      "D. $4$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-6|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{6}{3} = 2$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 9 = 0$ bằng:",
    "options": [
      "A. $3$",
      "B. $9$",
      "C. $4$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-9|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{9}{3} = 3$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 12 = 0$ bằng:",
    "options": [
      "A. $4$",
      "B. $12$",
      "C. $5$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-12|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{12}{3} = 4$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 15 = 0$ bằng:",
    "options": [
      "A. $5$",
      "B. $15$",
      "C. $6$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-15|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{15}{3} = 5$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 18 = 0$ bằng:",
    "options": [
      "A. $6$",
      "B. $18$",
      "C. $7$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-18|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{18}{3} = 6$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 21 = 0$ bằng:",
    "options": [
      "A. $7$",
      "B. $21$",
      "C. $8$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-21|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{21}{3} = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 24 = 0$ bằng:",
    "options": [
      "A. $8$",
      "B. $24$",
      "C. $9$",
      "D. $16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-24|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{24}{3} = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 27 = 0$ bằng:",
    "options": [
      "A. $9$",
      "B. $27$",
      "C. $10$",
      "D. $18$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-27|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{27}{3} = 9$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 30 = 0$ bằng:",
    "options": [
      "A. $10$",
      "B. $30$",
      "C. $11$",
      "D. $20$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-30|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{30}{3} = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 33 = 0$ bằng:",
    "options": [
      "A. $11$",
      "B. $33$",
      "C. $12$",
      "D. $22$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-33|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{33}{3} = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 36 = 0$ bằng:",
    "options": [
      "A. $12$",
      "B. $36$",
      "C. $13$",
      "D. $24$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-36|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{36}{3} = 12$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_02_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_02",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 15 (Phần 1): Phương trình tham số và chính tắc của đường thẳng"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 3 = 0$ bằng:",
    "options": [
      "A. $1$",
      "B. $3$",
      "C. $2$",
      "D. $2$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-3|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{3}{3} = 1$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 6 = 0$ bằng:",
    "options": [
      "A. $2$",
      "B. $6$",
      "C. $3$",
      "D. $4$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-6|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{6}{3} = 2$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 9 = 0$ bằng:",
    "options": [
      "A. $3$",
      "B. $9$",
      "C. $4$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-9|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{9}{3} = 3$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 12 = 0$ bằng:",
    "options": [
      "A. $4$",
      "B. $12$",
      "C. $5$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-12|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{12}{3} = 4$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 15 = 0$ bằng:",
    "options": [
      "A. $5$",
      "B. $15$",
      "C. $6$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-15|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{15}{3} = 5$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 18 = 0$ bằng:",
    "options": [
      "A. $6$",
      "B. $18$",
      "C. $7$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-18|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{18}{3} = 6$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 21 = 0$ bằng:",
    "options": [
      "A. $7$",
      "B. $21$",
      "C. $8$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-21|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{21}{3} = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 24 = 0$ bằng:",
    "options": [
      "A. $8$",
      "B. $24$",
      "C. $9$",
      "D. $16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-24|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{24}{3} = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 27 = 0$ bằng:",
    "options": [
      "A. $9$",
      "B. $27$",
      "C. $10$",
      "D. $18$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-27|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{27}{3} = 9$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 30 = 0$ bằng:",
    "options": [
      "A. $10$",
      "B. $30$",
      "C. $11$",
      "D. $20$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-30|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{30}{3} = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 33 = 0$ bằng:",
    "options": [
      "A. $11$",
      "B. $33$",
      "C. $12$",
      "D. $22$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-33|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{33}{3} = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 36 = 0$ bằng:",
    "options": [
      "A. $12$",
      "B. $36$",
      "C. $13$",
      "D. $24$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-36|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{36}{3} = 12$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_03_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_03",
    "sourceType": "lesson",
    "topic": "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 15 (Phần 2): Vị trí tương đối, Hình chiếu vuông góc & Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 3 = 0$ bằng:",
    "options": [
      "A. $1$",
      "B. $3$",
      "C. $2$",
      "D. $2$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-3|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{3}{3} = 1$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 6 = 0$ bằng:",
    "options": [
      "A. $2$",
      "B. $6$",
      "C. $3$",
      "D. $4$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-6|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{6}{3} = 2$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 9 = 0$ bằng:",
    "options": [
      "A. $3$",
      "B. $9$",
      "C. $4$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-9|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{9}{3} = 3$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 12 = 0$ bằng:",
    "options": [
      "A. $4$",
      "B. $12$",
      "C. $5$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-12|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{12}{3} = 4$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 15 = 0$ bằng:",
    "options": [
      "A. $5$",
      "B. $15$",
      "C. $6$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-15|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{15}{3} = 5$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 18 = 0$ bằng:",
    "options": [
      "A. $6$",
      "B. $18$",
      "C. $7$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-18|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{18}{3} = 6$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 21 = 0$ bằng:",
    "options": [
      "A. $7$",
      "B. $21$",
      "C. $8$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-21|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{21}{3} = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 24 = 0$ bằng:",
    "options": [
      "A. $8$",
      "B. $24$",
      "C. $9$",
      "D. $16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-24|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{24}{3} = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 27 = 0$ bằng:",
    "options": [
      "A. $9$",
      "B. $27$",
      "C. $10$",
      "D. $18$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-27|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{27}{3} = 9$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 30 = 0$ bằng:",
    "options": [
      "A. $10$",
      "B. $30$",
      "C. $11$",
      "D. $20$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-30|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{30}{3} = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 33 = 0$ bằng:",
    "options": [
      "A. $11$",
      "B. $33$",
      "C. $12$",
      "D. $22$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-33|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{33}{3} = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 36 = 0$ bằng:",
    "options": [
      "A. $12$",
      "B. $36$",
      "C. $13$",
      "D. $24$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-36|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{36}{3} = 12$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 16: Công thức tính góc trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 16: Công thức tính góc trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 16: Công thức tính góc trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 16: Công thức tính góc trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 16: Công thức tính góc trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 16: Công thức tính góc trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 16: Công thức tính góc trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 16: Công thức tính góc trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 16: Công thức tính góc trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 16: Công thức tính góc trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 16: Công thức tính góc trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_04_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_04",
    "sourceType": "lesson",
    "topic": "Bài 16: Công thức tính góc trong không gian Oxyz",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 16: Công thức tính góc trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 3 = 0$ bằng:",
    "options": [
      "A. $1$",
      "B. $3$",
      "C. $2$",
      "D. $2$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-3|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{3}{3} = 1$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 6 = 0$ bằng:",
    "options": [
      "A. $2$",
      "B. $6$",
      "C. $3$",
      "D. $4$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-6|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{6}{3} = 2$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 9 = 0$ bằng:",
    "options": [
      "A. $3$",
      "B. $9$",
      "C. $4$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-9|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{9}{3} = 3$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 12 = 0$ bằng:",
    "options": [
      "A. $4$",
      "B. $12$",
      "C. $5$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-12|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{12}{3} = 4$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 15 = 0$ bằng:",
    "options": [
      "A. $5$",
      "B. $15$",
      "C. $6$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-15|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{15}{3} = 5$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 18 = 0$ bằng:",
    "options": [
      "A. $6$",
      "B. $18$",
      "C. $7$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-18|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{18}{3} = 6$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 21 = 0$ bằng:",
    "options": [
      "A. $7$",
      "B. $21$",
      "C. $8$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-21|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{21}{3} = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 24 = 0$ bằng:",
    "options": [
      "A. $8$",
      "B. $24$",
      "C. $9$",
      "D. $16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-24|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{24}{3} = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 27 = 0$ bằng:",
    "options": [
      "A. $9$",
      "B. $27$",
      "C. $10$",
      "D. $18$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-27|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{27}{3} = 9$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 30 = 0$ bằng:",
    "options": [
      "A. $10$",
      "B. $30$",
      "C. $11$",
      "D. $20$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-30|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{30}{3} = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 33 = 0$ bằng:",
    "options": [
      "A. $11$",
      "B. $33$",
      "C. $12$",
      "D. $22$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-33|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{33}{3} = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "choice",
    "level": "van_dung",
    "content": "Trong không gian $Oxyz$, khoảng cách từ gốc tọa độ $O(0;0;0)$ đến mặt phẳng $(P): 2x - y + 2z - 36 = 0$ bằng:",
    "options": [
      "A. $12$",
      "B. $36$",
      "C. $13$",
      "D. $24$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$d(O, (P)) = \\frac{|-36|}{\\sqrt{2^2 + (-1)^2 + 2^2}} = \\frac{36}{3} = 12$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mặt phẳng Oxyz",
      "Khoảng cách"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 17: Phương trình mặt cầu trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 17: Phương trình mặt cầu trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 17: Phương trình mặt cầu trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 17: Phương trình mặt cầu trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 17: Phương trình mặt cầu trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 17: Phương trình mặt cầu trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 17: Phương trình mặt cầu trong không gian Oxyz**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 17: Phương trình mặt cầu trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 17: Phương trình mặt cầu trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 17: Phương trình mặt cầu trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 17: Phương trình mặt cầu trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_OXYZ_05_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": "BG_TOAN_OXYZ_05",
    "sourceType": "lesson",
    "topic": "Bài 17: Phương trình mặt cầu trong không gian Oxyz",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 17: Phương trình mặt cầu trong không gian Oxyz"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.03$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.06$",
      "B. $0.03$",
      "C. $0.16$",
      "D. $0.01$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.03}{0{,}5} = 0.06$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.06$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.12$",
      "B. $0.06$",
      "C. $0.22$",
      "D. $0.02$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.06}{0{,}5} = 0.12$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.09$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.18$",
      "B. $0.09$",
      "C. $0.28$",
      "D. $0.08$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.09}{0{,}5} = 0.18$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.12$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.24$",
      "B. $0.12$",
      "C. $0.34$",
      "D. $0.14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.12}{0{,}5} = 0.24$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.15$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.30$",
      "B. $0.15$",
      "C. $0.40$",
      "D. $0.20$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.15}{0{,}5} = 0.30$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.18$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.36$",
      "B. $0.18$",
      "C. $0.46$",
      "D. $0.26$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.18}{0{,}5} = 0.36$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.21$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.42$",
      "B. $0.21$",
      "C. $0.52$",
      "D. $0.32$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.21}{0{,}5} = 0.42$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.24$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.48$",
      "B. $0.24$",
      "C. $0.58$",
      "D. $0.38$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.24}{0{,}5} = 0.48$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.27$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.54$",
      "B. $0.27$",
      "C. $0.64$",
      "D. $0.44$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.27}{0{,}5} = 0.54$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.30$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.60$",
      "B. $0.30$",
      "C. $0.70$",
      "D. $0.50$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.30}{0{,}5} = 0.60$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "choice",
    "level": "van_dung",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.33$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.66$",
      "B. $0.33$",
      "C. $0.76$",
      "D. $0.56$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.33}{0{,}5} = 0.66$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "choice",
    "level": "van_dung",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.36$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.72$",
      "B. $0.36$",
      "C. $0.82$",
      "D. $0.62$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.36}{0{,}5} = 0.72$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_01_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_01",
    "sourceType": "lesson",
    "topic": "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 18: Xác suất có điều kiện P(A|B) và quy tắc nhân xác suất"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.03$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.06$",
      "B. $0.03$",
      "C. $0.16$",
      "D. $0.01$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.03}{0{,}5} = 0.06$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.06$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.12$",
      "B. $0.06$",
      "C. $0.22$",
      "D. $0.02$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.06}{0{,}5} = 0.12$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.09$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.18$",
      "B. $0.09$",
      "C. $0.28$",
      "D. $0.08$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.09}{0{,}5} = 0.18$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.12$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.24$",
      "B. $0.12$",
      "C. $0.34$",
      "D. $0.14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.12}{0{,}5} = 0.24$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.15$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.30$",
      "B. $0.15$",
      "C. $0.40$",
      "D. $0.20$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.15}{0{,}5} = 0.30$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.18$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.36$",
      "B. $0.18$",
      "C. $0.46$",
      "D. $0.26$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.18}{0{,}5} = 0.36$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.21$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.42$",
      "B. $0.21$",
      "C. $0.52$",
      "D. $0.32$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.21}{0{,}5} = 0.42$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.24$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.48$",
      "B. $0.24$",
      "C. $0.58$",
      "D. $0.38$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.24}{0{,}5} = 0.48$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.27$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.54$",
      "B. $0.27$",
      "C. $0.64$",
      "D. $0.44$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.27}{0{,}5} = 0.54$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.30$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.60$",
      "B. $0.30$",
      "C. $0.70$",
      "D. $0.50$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.30}{0{,}5} = 0.60$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "choice",
    "level": "van_dung",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.33$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.66$",
      "B. $0.33$",
      "C. $0.76$",
      "D. $0.56$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.33}{0{,}5} = 0.66$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "choice",
    "level": "van_dung",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.36$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.72$",
      "B. $0.36$",
      "C. $0.82$",
      "D. $0.62$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.36}{0{,}5} = 0.72$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 19 (Phần 1): Công thức xác suất toàn phần**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 19 (Phần 1): Công thức xác suất toàn phần"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 19 (Phần 1): Công thức xác suất toàn phần**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 19 (Phần 1): Công thức xác suất toàn phần"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 19 (Phần 1): Công thức xác suất toàn phần**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 19 (Phần 1): Công thức xác suất toàn phần"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 19 (Phần 1): Công thức xác suất toàn phần**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 19 (Phần 1): Công thức xác suất toàn phần"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 19 (Phần 1): Công thức xác suất toàn phần"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 19 (Phần 1): Công thức xác suất toàn phần"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 19 (Phần 1): Công thức xác suất toàn phần"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_02_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_02",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 1): Công thức xác suất toàn phần",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 19 (Phần 1): Công thức xác suất toàn phần"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.03$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.06$",
      "B. $0.03$",
      "C. $0.16$",
      "D. $0.01$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.03}{0{,}5} = 0.06$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.06$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.12$",
      "B. $0.06$",
      "C. $0.22$",
      "D. $0.02$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.06}{0{,}5} = 0.12$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.09$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.18$",
      "B. $0.09$",
      "C. $0.28$",
      "D. $0.08$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.09}{0{,}5} = 0.18$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.12$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.24$",
      "B. $0.12$",
      "C. $0.34$",
      "D. $0.14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.12}{0{,}5} = 0.24$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.15$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.30$",
      "B. $0.15$",
      "C. $0.40$",
      "D. $0.20$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.15}{0{,}5} = 0.30$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.18$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.36$",
      "B. $0.18$",
      "C. $0.46$",
      "D. $0.26$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.18}{0{,}5} = 0.36$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.21$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.42$",
      "B. $0.21$",
      "C. $0.52$",
      "D. $0.32$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.21}{0{,}5} = 0.42$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.24$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.48$",
      "B. $0.24$",
      "C. $0.58$",
      "D. $0.38$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.24}{0{,}5} = 0.48$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.27$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.54$",
      "B. $0.27$",
      "C. $0.64$",
      "D. $0.44$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.27}{0{,}5} = 0.54$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.30$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.60$",
      "B. $0.30$",
      "C. $0.70$",
      "D. $0.50$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.30}{0{,}5} = 0.60$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "choice",
    "level": "van_dung",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.33$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.66$",
      "B. $0.33$",
      "C. $0.76$",
      "D. $0.56$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.33}{0{,}5} = 0.66$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "choice",
    "level": "van_dung",
    "content": "Cho hai biến cố $A, B$ thỏa mãn $P(B) = 0{,}5$ và $P(A \\cap B) = 0.36$. Xác suất có điều kiện $P(A \\mid B)$ bằng:",
    "options": [
      "A. $0.72$",
      "B. $0.36$",
      "C. $0.82$",
      "D. $0.62$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Áp dụng công thức xác suất có điều kiện: $P(A \\mid B) = \\frac{P(A \\cap B)}{P(B)} = \\frac{0.36}{0{,}5} = 0.72$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Xác suất có điều kiện"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược"
    ]
  },
  {
    "id": "Q_BG_TOAN_XS_03_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": "BG_TOAN_XS_03",
    "sourceType": "lesson",
    "topic": "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Bài 19 (Phần 2): Công thức Bayes và Bài toán suy luận ngược"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_L01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Nghiệm của phương trình $2^{x - 1} = 8$ là:",
    "options": [
      "A. $x = 4$",
      "B. $x = 3$",
      "C. $x = -2$",
      "D. $x = 3$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $2^{x - 1} = 2^3 \\Leftrightarrow x - 1 = 3 \\Leftrightarrow x = 4$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mũ và Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_L02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Nghiệm của phương trình $2^{x - 2} = 8$ là:",
    "options": [
      "A. $x = 5$",
      "B. $x = 4$",
      "C. $x = -1$",
      "D. $x = 6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $2^{x - 2} = 2^3 \\Leftrightarrow x - 2 = 3 \\Leftrightarrow x = 5$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mũ và Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_L03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Nghiệm của phương trình $2^{x - 3} = 8$ là:",
    "options": [
      "A. $x = 6$",
      "B. $x = 5$",
      "C. $x = 0$",
      "D. $x = 9$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $2^{x - 3} = 2^3 \\Leftrightarrow x - 3 = 3 \\Leftrightarrow x = 6$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mũ và Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_L04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Nghiệm của phương trình $2^{x - 4} = 8$ là:",
    "options": [
      "A. $x = 7$",
      "B. $x = 6$",
      "C. $x = 1$",
      "D. $x = 12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $2^{x - 4} = 2^3 \\Leftrightarrow x - 4 = 3 \\Leftrightarrow x = 7$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mũ và Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_L05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Nghiệm của phương trình $2^{x - 5} = 8$ là:",
    "options": [
      "A. $x = 8$",
      "B. $x = 7$",
      "C. $x = 2$",
      "D. $x = 15$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $2^{x - 5} = 2^3 \\Leftrightarrow x - 5 = 3 \\Leftrightarrow x = 8$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mũ và Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_L06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Nghiệm của phương trình $2^{x - 6} = 8$ là:",
    "options": [
      "A. $x = 9$",
      "B. $x = 8$",
      "C. $x = 3$",
      "D. $x = 18$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $2^{x - 6} = 2^3 \\Leftrightarrow x - 6 = 3 \\Leftrightarrow x = 9$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mũ và Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_L07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Nghiệm của phương trình $2^{x - 7} = 8$ là:",
    "options": [
      "A. $x = 10$",
      "B. $x = 9$",
      "C. $x = 4$",
      "D. $x = 21$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $2^{x - 7} = 2^3 \\Leftrightarrow x - 7 = 3 \\Leftrightarrow x = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mũ và Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_L08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Nghiệm của phương trình $2^{x - 8} = 8$ là:",
    "options": [
      "A. $x = 11$",
      "B. $x = 10$",
      "C. $x = 5$",
      "D. $x = 24$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $2^{x - 8} = 2^3 \\Leftrightarrow x - 8 = 3 \\Leftrightarrow x = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mũ và Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_L09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Nghiệm của phương trình $2^{x - 9} = 8$ là:",
    "options": [
      "A. $x = 12$",
      "B. $x = 11$",
      "C. $x = 6$",
      "D. $x = 27$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $2^{x - 9} = 2^3 \\Leftrightarrow x - 9 = 3 \\Leftrightarrow x = 12$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mũ và Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_L10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Nghiệm của phương trình $2^{x - 10} = 8$ là:",
    "options": [
      "A. $x = 13$",
      "B. $x = 12$",
      "C. $x = 7$",
      "D. $x = 30$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $2^{x - 10} = 2^3 \\Leftrightarrow x - 10 = 3 \\Leftrightarrow x = 13$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mũ và Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_L11",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "choice",
    "level": "van_dung",
    "content": "Nghiệm của phương trình $2^{x - 11} = 8$ là:",
    "options": [
      "A. $x = 14$",
      "B. $x = 13$",
      "C. $x = 8$",
      "D. $x = 33$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $2^{x - 11} = 2^3 \\Leftrightarrow x - 11 = 3 \\Leftrightarrow x = 14$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mũ và Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_L12",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "choice",
    "level": "van_dung",
    "content": "Nghiệm của phương trình $2^{x - 12} = 8$ là:",
    "options": [
      "A. $x = 15$",
      "B. $x = 14$",
      "C. $x = 9$",
      "D. $x = 36$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ta có $2^{x - 12} = 2^3 \\Leftrightarrow x - 12 = 3 \\Leftrightarrow x = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mũ và Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_TF01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 6x + 1$ liên quan đến chủ đề **Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 6$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{2}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 6x + 1)' = 3x^2 - 6$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=2>0$ nên $x^2=2$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_TF02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "true_false",
    "level": "thong_hieu",
    "content": "Xét hàm số $f(x) = x^3 - 9x + 1$ liên quan đến chủ đề **Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 9$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{3}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 9x + 1)' = 3x^2 - 9$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=3>0$ nên $x^2=3$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_TF03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 12x + 1$ liên quan đến chủ đề **Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 12$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{4}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 12x + 1)' = 3x^2 - 12$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=4>0$ nên $x^2=4$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_TF04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "true_false",
    "level": "van_dung",
    "content": "Xét hàm số $f(x) = x^3 - 15x + 1$ liên quan đến chủ đề **Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit**. Xét tính Đúng/Sai của các mệnh đề sau:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Đạo hàm của hàm số là $f'(x) = 3x^2 - 15$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Giá trị $f(0) = 1$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Đồ thị hàm số đi qua gốc tọa độ $O(0;0)$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Hàm số có đúng 2 điểm cực trị vì $f'(x) = 0$ có 2 nghiệm phân biệt $x = \\pm\\sqrt{5}$.",
        "isCorrect": true
      }
    ],
    "explanation": "a) Đúng: $(x^3 - 15x + 1)' = 3x^2 - 15$. b) Đúng: $f(0)=1$. c) Sai vì $f(0)=1 \\ne 0$. d) Đúng vì $a=5>0$ nên $x^2=5$ có 2 nghiệm phân biệt.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Đúng/Sai",
      "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_SA01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 1x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "7",
    "explanation": "Ta có $f'(x) = 2x + 3 \\Rightarrow f'(2) = 2\\cdot 2 + 3 = 7$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_SA02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "short_answer",
    "level": "thong_hieu",
    "content": "Cho hàm số $f(x) = 2x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "11",
    "explanation": "Ta có $f'(x) = 4x + 3 \\Rightarrow f'(2) = 4\\cdot 2 + 3 = 11$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_SA03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 3x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "15",
    "explanation": "Ta có $f'(x) = 6x + 3 \\Rightarrow f'(2) = 6\\cdot 2 + 3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit"
    ]
  },
  {
    "id": "Q_BG_TOAN_MULOG_01_SA04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": "BG_TOAN_MULOG_01",
    "sourceType": "lesson",
    "topic": "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit",
    "type": "short_answer",
    "level": "van_dung",
    "content": "Cho hàm số $f(x) = 4x^2 + 3x - 1$. Tính giá trị đạo hàm $f'(2)$ (nhập kết quả là số nguyên).",
    "shortAnswerKey": "19",
    "explanation": "Ta có $f'(x) = 8x + 3 \\Rightarrow f'(2) = 8\\cdot 2 + 3 = 19$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Trả lời ngắn",
      "Chuyên đề Tổng ôn: Hàm số, Phương trình & Bất phương trình Mũ – Lôgarit"
    ]
  },
  {
    "id": "Q_EXT_TOAN_KSHS_01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Ứng dụng đạo hàm nâng cao",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Ứng dụng đạo hàm nâng cao] Cho biểu thức $P = \\int_0^{2} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $8$",
      "B. $10$",
      "C. $7$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{2} = 2^2 + 2\\cdot2 = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Ứng dụng đạo hàm nâng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_KSHS_02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Ứng dụng đạo hàm nâng cao",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Ứng dụng đạo hàm nâng cao] Cho biểu thức $P = \\int_0^{3} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $15$",
      "B. $17$",
      "C. $14$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{3} = 3^2 + 2\\cdot3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Ứng dụng đạo hàm nâng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_KSHS_03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Ứng dụng đạo hàm nâng cao",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Ứng dụng đạo hàm nâng cao] Cho biểu thức $P = \\int_0^{4} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $24$",
      "B. $26$",
      "C. $23$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{4} = 4^2 + 2\\cdot4 = 24$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Ứng dụng đạo hàm nâng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_KSHS_04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Ứng dụng đạo hàm nâng cao",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Ứng dụng đạo hàm nâng cao] Cho biểu thức $P = \\int_0^{5} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $35$",
      "B. $37$",
      "C. $34$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{5} = 5^2 + 2\\cdot5 = 35$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Ứng dụng đạo hàm nâng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_KSHS_05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Ứng dụng đạo hàm nâng cao",
    "type": "choice",
    "level": "van_dung",
    "content": "[Mở rộng Ứng dụng đạo hàm nâng cao] Cho biểu thức $P = \\int_0^{6} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $48$",
      "B. $50$",
      "C. $47$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{6} = 6^2 + 2\\cdot6 = 48$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Ứng dụng đạo hàm nâng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_KSHS_06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Ứng dụng đạo hàm nâng cao",
    "type": "choice",
    "level": "van_dung",
    "content": "[Mở rộng Ứng dụng đạo hàm nâng cao] Cho biểu thức $P = \\int_0^{7} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $63$",
      "B. $65$",
      "C. $62$",
      "D. $16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{7} = 7^2 + 2\\cdot7 = 63$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Ứng dụng đạo hàm nâng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_KSHS_07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Ứng dụng đạo hàm nâng cao",
    "type": "true_false",
    "level": "van_dung",
    "content": "[Mở rộng Ứng dụng đạo hàm nâng cao] Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 7)^2 + (y + 1)^2 + z^2 = 25$. Xét tính Đúng/Sai:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Tâm mặt cầu là $I(7; -1; 0)$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Bán kính mặt cầu là $R = 5$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Mặt cầu đi qua điểm $A(0; 0; 0)$ với mọi $m$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Đường kính mặt cầu bằng $10$.",
        "isCorrect": true
      }
    ],
    "explanation": "Từ phương trình chuẩn suy ra tâm $I(7; -1; 0)$, bán kính $R = \\sqrt{25} = 5$, đường kính $2R = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Mở rộng 30%",
      "Đúng/Sai"
    ]
  },
  {
    "id": "Q_EXT_TOAN_KSHS_08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Ứng dụng đạo hàm nâng cao",
    "type": "true_false",
    "level": "van_dung",
    "content": "[Mở rộng Ứng dụng đạo hàm nâng cao] Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 8)^2 + (y + 1)^2 + z^2 = 25$. Xét tính Đúng/Sai:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Tâm mặt cầu là $I(8; -1; 0)$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Bán kính mặt cầu là $R = 5$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Mặt cầu đi qua điểm $A(0; 0; 0)$ với mọi $m$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Đường kính mặt cầu bằng $10$.",
        "isCorrect": true
      }
    ],
    "explanation": "Từ phương trình chuẩn suy ra tâm $I(8; -1; 0)$, bán kính $R = \\sqrt{25} = 5$, đường kính $2R = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Mở rộng 30%",
      "Đúng/Sai"
    ]
  },
  {
    "id": "Q_EXT_TOAN_KSHS_09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Ứng dụng đạo hàm nâng cao",
    "type": "short_answer",
    "level": "van_dung",
    "content": "[Mở rộng Ứng dụng đạo hàm nâng cao] Tìm giá trị lớn nhất của hàm số $y = 3x + 4$ trên đoạn $[0; 9]$.",
    "shortAnswerKey": "31",
    "explanation": "Hàm số bậc nhất có hệ số góc $a = 3 > 0$ nên đồng biến trên $[0; 9]$, suy ra $\\max y = y(9) = 3\\cdot9 + 4 = 31$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Mở rộng 30%",
      "Trả lời ngắn"
    ]
  },
  {
    "id": "Q_EXT_TOAN_KSHS_10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_KSHS",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Ứng dụng đạo hàm nâng cao",
    "type": "short_answer",
    "level": "van_dung",
    "content": "[Mở rộng Ứng dụng đạo hàm nâng cao] Tìm giá trị lớn nhất của hàm số $y = 3x + 4$ trên đoạn $[0; 10]$.",
    "shortAnswerKey": "34",
    "explanation": "Hàm số bậc nhất có hệ số góc $a = 3 > 0$ nên đồng biến trên $[0; 10]$, suy ra $\\max y = y(10) = 3\\cdot10 + 4 = 34$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Mở rộng 30%",
      "Trả lời ngắn"
    ]
  },
  {
    "id": "Q_EXT_TOAN_HHKG_01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Vectơ không gian nâng cao",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Vectơ không gian nâng cao] Cho biểu thức $P = \\int_0^{2} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $8$",
      "B. $10$",
      "C. $7$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{2} = 2^2 + 2\\cdot2 = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Vectơ không gian nâng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_HHKG_02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Vectơ không gian nâng cao",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Vectơ không gian nâng cao] Cho biểu thức $P = \\int_0^{3} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $15$",
      "B. $17$",
      "C. $14$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{3} = 3^2 + 2\\cdot3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Vectơ không gian nâng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_HHKG_03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Vectơ không gian nâng cao",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Vectơ không gian nâng cao] Cho biểu thức $P = \\int_0^{4} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $24$",
      "B. $26$",
      "C. $23$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{4} = 4^2 + 2\\cdot4 = 24$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Vectơ không gian nâng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_HHKG_04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Vectơ không gian nâng cao",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Vectơ không gian nâng cao] Cho biểu thức $P = \\int_0^{5} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $35$",
      "B. $37$",
      "C. $34$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{5} = 5^2 + 2\\cdot5 = 35$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Vectơ không gian nâng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_HHKG_05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Vectơ không gian nâng cao",
    "type": "choice",
    "level": "van_dung",
    "content": "[Mở rộng Vectơ không gian nâng cao] Cho biểu thức $P = \\int_0^{6} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $48$",
      "B. $50$",
      "C. $47$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{6} = 6^2 + 2\\cdot6 = 48$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Vectơ không gian nâng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_HHKG_06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Vectơ không gian nâng cao",
    "type": "choice",
    "level": "van_dung",
    "content": "[Mở rộng Vectơ không gian nâng cao] Cho biểu thức $P = \\int_0^{7} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $63$",
      "B. $65$",
      "C. $62$",
      "D. $16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{7} = 7^2 + 2\\cdot7 = 63$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Vectơ không gian nâng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_HHKG_07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Vectơ không gian nâng cao",
    "type": "true_false",
    "level": "van_dung",
    "content": "[Mở rộng Vectơ không gian nâng cao] Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 7)^2 + (y + 1)^2 + z^2 = 25$. Xét tính Đúng/Sai:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Tâm mặt cầu là $I(7; -1; 0)$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Bán kính mặt cầu là $R = 5$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Mặt cầu đi qua điểm $A(0; 0; 0)$ với mọi $m$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Đường kính mặt cầu bằng $10$.",
        "isCorrect": true
      }
    ],
    "explanation": "Từ phương trình chuẩn suy ra tâm $I(7; -1; 0)$, bán kính $R = \\sqrt{25} = 5$, đường kính $2R = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Mở rộng 30%",
      "Đúng/Sai"
    ]
  },
  {
    "id": "Q_EXT_TOAN_HHKG_08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Vectơ không gian nâng cao",
    "type": "true_false",
    "level": "van_dung",
    "content": "[Mở rộng Vectơ không gian nâng cao] Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 8)^2 + (y + 1)^2 + z^2 = 25$. Xét tính Đúng/Sai:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Tâm mặt cầu là $I(8; -1; 0)$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Bán kính mặt cầu là $R = 5$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Mặt cầu đi qua điểm $A(0; 0; 0)$ với mọi $m$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Đường kính mặt cầu bằng $10$.",
        "isCorrect": true
      }
    ],
    "explanation": "Từ phương trình chuẩn suy ra tâm $I(8; -1; 0)$, bán kính $R = \\sqrt{25} = 5$, đường kính $2R = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Mở rộng 30%",
      "Đúng/Sai"
    ]
  },
  {
    "id": "Q_EXT_TOAN_HHKG_09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Vectơ không gian nâng cao",
    "type": "short_answer",
    "level": "van_dung",
    "content": "[Mở rộng Vectơ không gian nâng cao] Tìm giá trị lớn nhất của hàm số $y = 3x + 4$ trên đoạn $[0; 9]$.",
    "shortAnswerKey": "31",
    "explanation": "Hàm số bậc nhất có hệ số góc $a = 3 > 0$ nên đồng biến trên $[0; 9]$, suy ra $\\max y = y(9) = 3\\cdot9 + 4 = 31$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Mở rộng 30%",
      "Trả lời ngắn"
    ]
  },
  {
    "id": "Q_EXT_TOAN_HHKG_10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_HHKG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Vectơ không gian nâng cao",
    "type": "short_answer",
    "level": "van_dung",
    "content": "[Mở rộng Vectơ không gian nâng cao] Tìm giá trị lớn nhất của hàm số $y = 3x + 4$ trên đoạn $[0; 10]$.",
    "shortAnswerKey": "34",
    "explanation": "Hàm số bậc nhất có hệ số góc $a = 3 > 0$ nên đồng biến trên $[0; 10]$, suy ra $\\max y = y(10) = 3\\cdot10 + 4 = 34$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Mở rộng 30%",
      "Trả lời ngắn"
    ]
  },
  {
    "id": "Q_EXT_TOAN_THONGKE_12_01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Thống kê ghép nhóm mở rộng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Thống kê ghép nhóm mở rộng] Cho biểu thức $P = \\int_0^{2} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $8$",
      "B. $10$",
      "C. $7$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{2} = 2^2 + 2\\cdot2 = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Thống kê ghép nhóm mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_THONGKE_12_02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Thống kê ghép nhóm mở rộng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Thống kê ghép nhóm mở rộng] Cho biểu thức $P = \\int_0^{3} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $15$",
      "B. $17$",
      "C. $14$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{3} = 3^2 + 2\\cdot3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Thống kê ghép nhóm mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_THONGKE_12_03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Thống kê ghép nhóm mở rộng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Thống kê ghép nhóm mở rộng] Cho biểu thức $P = \\int_0^{4} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $24$",
      "B. $26$",
      "C. $23$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{4} = 4^2 + 2\\cdot4 = 24$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Thống kê ghép nhóm mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_THONGKE_12_04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Thống kê ghép nhóm mở rộng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Thống kê ghép nhóm mở rộng] Cho biểu thức $P = \\int_0^{5} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $35$",
      "B. $37$",
      "C. $34$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{5} = 5^2 + 2\\cdot5 = 35$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Thống kê ghép nhóm mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_THONGKE_12_05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Thống kê ghép nhóm mở rộng",
    "type": "choice",
    "level": "van_dung",
    "content": "[Mở rộng Thống kê ghép nhóm mở rộng] Cho biểu thức $P = \\int_0^{6} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $48$",
      "B. $50$",
      "C. $47$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{6} = 6^2 + 2\\cdot6 = 48$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Thống kê ghép nhóm mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_THONGKE_12_06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Thống kê ghép nhóm mở rộng",
    "type": "choice",
    "level": "van_dung",
    "content": "[Mở rộng Thống kê ghép nhóm mở rộng] Cho biểu thức $P = \\int_0^{7} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $63$",
      "B. $65$",
      "C. $62$",
      "D. $16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{7} = 7^2 + 2\\cdot7 = 63$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Thống kê ghép nhóm mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_THONGKE_12_07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Thống kê ghép nhóm mở rộng",
    "type": "true_false",
    "level": "van_dung",
    "content": "[Mở rộng Thống kê ghép nhóm mở rộng] Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 7)^2 + (y + 1)^2 + z^2 = 25$. Xét tính Đúng/Sai:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Tâm mặt cầu là $I(7; -1; 0)$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Bán kính mặt cầu là $R = 5$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Mặt cầu đi qua điểm $A(0; 0; 0)$ với mọi $m$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Đường kính mặt cầu bằng $10$.",
        "isCorrect": true
      }
    ],
    "explanation": "Từ phương trình chuẩn suy ra tâm $I(7; -1; 0)$, bán kính $R = \\sqrt{25} = 5$, đường kính $2R = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Mở rộng 30%",
      "Đúng/Sai"
    ]
  },
  {
    "id": "Q_EXT_TOAN_THONGKE_12_08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Thống kê ghép nhóm mở rộng",
    "type": "true_false",
    "level": "van_dung",
    "content": "[Mở rộng Thống kê ghép nhóm mở rộng] Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 8)^2 + (y + 1)^2 + z^2 = 25$. Xét tính Đúng/Sai:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Tâm mặt cầu là $I(8; -1; 0)$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Bán kính mặt cầu là $R = 5$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Mặt cầu đi qua điểm $A(0; 0; 0)$ với mọi $m$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Đường kính mặt cầu bằng $10$.",
        "isCorrect": true
      }
    ],
    "explanation": "Từ phương trình chuẩn suy ra tâm $I(8; -1; 0)$, bán kính $R = \\sqrt{25} = 5$, đường kính $2R = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Mở rộng 30%",
      "Đúng/Sai"
    ]
  },
  {
    "id": "Q_EXT_TOAN_THONGKE_12_09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Thống kê ghép nhóm mở rộng",
    "type": "short_answer",
    "level": "van_dung",
    "content": "[Mở rộng Thống kê ghép nhóm mở rộng] Tìm giá trị lớn nhất của hàm số $y = 3x + 4$ trên đoạn $[0; 9]$.",
    "shortAnswerKey": "31",
    "explanation": "Hàm số bậc nhất có hệ số góc $a = 3 > 0$ nên đồng biến trên $[0; 9]$, suy ra $\\max y = y(9) = 3\\cdot9 + 4 = 31$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Mở rộng 30%",
      "Trả lời ngắn"
    ]
  },
  {
    "id": "Q_EXT_TOAN_THONGKE_12_10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_THONGKE_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Thống kê ghép nhóm mở rộng",
    "type": "short_answer",
    "level": "van_dung",
    "content": "[Mở rộng Thống kê ghép nhóm mở rộng] Tìm giá trị lớn nhất của hàm số $y = 3x + 4$ trên đoạn $[0; 10]$.",
    "shortAnswerKey": "34",
    "explanation": "Hàm số bậc nhất có hệ số góc $a = 3 > 0$ nên đồng biến trên $[0; 10]$, suy ra $\\max y = y(10) = 3\\cdot10 + 4 = 34$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Mở rộng 30%",
      "Trả lời ngắn"
    ]
  },
  {
    "id": "Q_EXT_TOAN_NT_01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Nguyên hàm & Tích phân mở rộng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Nguyên hàm & Tích phân mở rộng] Cho biểu thức $P = \\int_0^{2} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $8$",
      "B. $10$",
      "C. $7$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{2} = 2^2 + 2\\cdot2 = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Nguyên hàm & Tích phân mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_NT_02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Nguyên hàm & Tích phân mở rộng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Nguyên hàm & Tích phân mở rộng] Cho biểu thức $P = \\int_0^{3} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $15$",
      "B. $17$",
      "C. $14$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{3} = 3^2 + 2\\cdot3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Nguyên hàm & Tích phân mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_NT_03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Nguyên hàm & Tích phân mở rộng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Nguyên hàm & Tích phân mở rộng] Cho biểu thức $P = \\int_0^{4} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $24$",
      "B. $26$",
      "C. $23$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{4} = 4^2 + 2\\cdot4 = 24$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Nguyên hàm & Tích phân mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_NT_04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Nguyên hàm & Tích phân mở rộng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Nguyên hàm & Tích phân mở rộng] Cho biểu thức $P = \\int_0^{5} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $35$",
      "B. $37$",
      "C. $34$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{5} = 5^2 + 2\\cdot5 = 35$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Nguyên hàm & Tích phân mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_NT_05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Nguyên hàm & Tích phân mở rộng",
    "type": "choice",
    "level": "van_dung",
    "content": "[Mở rộng Nguyên hàm & Tích phân mở rộng] Cho biểu thức $P = \\int_0^{6} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $48$",
      "B. $50$",
      "C. $47$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{6} = 6^2 + 2\\cdot6 = 48$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Nguyên hàm & Tích phân mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_NT_06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Nguyên hàm & Tích phân mở rộng",
    "type": "choice",
    "level": "van_dung",
    "content": "[Mở rộng Nguyên hàm & Tích phân mở rộng] Cho biểu thức $P = \\int_0^{7} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $63$",
      "B. $65$",
      "C. $62$",
      "D. $16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{7} = 7^2 + 2\\cdot7 = 63$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Nguyên hàm & Tích phân mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_NT_07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Nguyên hàm & Tích phân mở rộng",
    "type": "true_false",
    "level": "van_dung",
    "content": "[Mở rộng Nguyên hàm & Tích phân mở rộng] Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 7)^2 + (y + 1)^2 + z^2 = 25$. Xét tính Đúng/Sai:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Tâm mặt cầu là $I(7; -1; 0)$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Bán kính mặt cầu là $R = 5$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Mặt cầu đi qua điểm $A(0; 0; 0)$ với mọi $m$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Đường kính mặt cầu bằng $10$.",
        "isCorrect": true
      }
    ],
    "explanation": "Từ phương trình chuẩn suy ra tâm $I(7; -1; 0)$, bán kính $R = \\sqrt{25} = 5$, đường kính $2R = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Mở rộng 30%",
      "Đúng/Sai"
    ]
  },
  {
    "id": "Q_EXT_TOAN_NT_08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Nguyên hàm & Tích phân mở rộng",
    "type": "true_false",
    "level": "van_dung",
    "content": "[Mở rộng Nguyên hàm & Tích phân mở rộng] Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 8)^2 + (y + 1)^2 + z^2 = 25$. Xét tính Đúng/Sai:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Tâm mặt cầu là $I(8; -1; 0)$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Bán kính mặt cầu là $R = 5$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Mặt cầu đi qua điểm $A(0; 0; 0)$ với mọi $m$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Đường kính mặt cầu bằng $10$.",
        "isCorrect": true
      }
    ],
    "explanation": "Từ phương trình chuẩn suy ra tâm $I(8; -1; 0)$, bán kính $R = \\sqrt{25} = 5$, đường kính $2R = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Mở rộng 30%",
      "Đúng/Sai"
    ]
  },
  {
    "id": "Q_EXT_TOAN_NT_09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Nguyên hàm & Tích phân mở rộng",
    "type": "short_answer",
    "level": "van_dung",
    "content": "[Mở rộng Nguyên hàm & Tích phân mở rộng] Tìm giá trị lớn nhất của hàm số $y = 3x + 4$ trên đoạn $[0; 9]$.",
    "shortAnswerKey": "31",
    "explanation": "Hàm số bậc nhất có hệ số góc $a = 3 > 0$ nên đồng biến trên $[0; 9]$, suy ra $\\max y = y(9) = 3\\cdot9 + 4 = 31$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Mở rộng 30%",
      "Trả lời ngắn"
    ]
  },
  {
    "id": "Q_EXT_TOAN_NT_10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_NT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Nguyên hàm & Tích phân mở rộng",
    "type": "short_answer",
    "level": "van_dung",
    "content": "[Mở rộng Nguyên hàm & Tích phân mở rộng] Tìm giá trị lớn nhất của hàm số $y = 3x + 4$ trên đoạn $[0; 10]$.",
    "shortAnswerKey": "34",
    "explanation": "Hàm số bậc nhất có hệ số góc $a = 3 > 0$ nên đồng biến trên $[0; 10]$, suy ra $\\max y = y(10) = 3\\cdot10 + 4 = 34$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Mở rộng 30%",
      "Trả lời ngắn"
    ]
  },
  {
    "id": "Q_EXT_TOAN_OXYZ_PT_01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Hình học Oxyz tổng hợp",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Hình học Oxyz tổng hợp] Cho biểu thức $P = \\int_0^{2} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $8$",
      "B. $10$",
      "C. $7$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{2} = 2^2 + 2\\cdot2 = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Hình học Oxyz tổng hợp"
    ]
  },
  {
    "id": "Q_EXT_TOAN_OXYZ_PT_02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Hình học Oxyz tổng hợp",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Hình học Oxyz tổng hợp] Cho biểu thức $P = \\int_0^{3} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $15$",
      "B. $17$",
      "C. $14$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{3} = 3^2 + 2\\cdot3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Hình học Oxyz tổng hợp"
    ]
  },
  {
    "id": "Q_EXT_TOAN_OXYZ_PT_03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Hình học Oxyz tổng hợp",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Hình học Oxyz tổng hợp] Cho biểu thức $P = \\int_0^{4} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $24$",
      "B. $26$",
      "C. $23$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{4} = 4^2 + 2\\cdot4 = 24$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Hình học Oxyz tổng hợp"
    ]
  },
  {
    "id": "Q_EXT_TOAN_OXYZ_PT_04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Hình học Oxyz tổng hợp",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Hình học Oxyz tổng hợp] Cho biểu thức $P = \\int_0^{5} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $35$",
      "B. $37$",
      "C. $34$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{5} = 5^2 + 2\\cdot5 = 35$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Hình học Oxyz tổng hợp"
    ]
  },
  {
    "id": "Q_EXT_TOAN_OXYZ_PT_05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Hình học Oxyz tổng hợp",
    "type": "choice",
    "level": "van_dung",
    "content": "[Mở rộng Hình học Oxyz tổng hợp] Cho biểu thức $P = \\int_0^{6} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $48$",
      "B. $50$",
      "C. $47$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{6} = 6^2 + 2\\cdot6 = 48$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Hình học Oxyz tổng hợp"
    ]
  },
  {
    "id": "Q_EXT_TOAN_OXYZ_PT_06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Hình học Oxyz tổng hợp",
    "type": "choice",
    "level": "van_dung",
    "content": "[Mở rộng Hình học Oxyz tổng hợp] Cho biểu thức $P = \\int_0^{7} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $63$",
      "B. $65$",
      "C. $62$",
      "D. $16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{7} = 7^2 + 2\\cdot7 = 63$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Hình học Oxyz tổng hợp"
    ]
  },
  {
    "id": "Q_EXT_TOAN_OXYZ_PT_07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Hình học Oxyz tổng hợp",
    "type": "true_false",
    "level": "van_dung",
    "content": "[Mở rộng Hình học Oxyz tổng hợp] Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 7)^2 + (y + 1)^2 + z^2 = 25$. Xét tính Đúng/Sai:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Tâm mặt cầu là $I(7; -1; 0)$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Bán kính mặt cầu là $R = 5$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Mặt cầu đi qua điểm $A(0; 0; 0)$ với mọi $m$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Đường kính mặt cầu bằng $10$.",
        "isCorrect": true
      }
    ],
    "explanation": "Từ phương trình chuẩn suy ra tâm $I(7; -1; 0)$, bán kính $R = \\sqrt{25} = 5$, đường kính $2R = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Mở rộng 30%",
      "Đúng/Sai"
    ]
  },
  {
    "id": "Q_EXT_TOAN_OXYZ_PT_08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Hình học Oxyz tổng hợp",
    "type": "true_false",
    "level": "van_dung",
    "content": "[Mở rộng Hình học Oxyz tổng hợp] Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 8)^2 + (y + 1)^2 + z^2 = 25$. Xét tính Đúng/Sai:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Tâm mặt cầu là $I(8; -1; 0)$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Bán kính mặt cầu là $R = 5$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Mặt cầu đi qua điểm $A(0; 0; 0)$ với mọi $m$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Đường kính mặt cầu bằng $10$.",
        "isCorrect": true
      }
    ],
    "explanation": "Từ phương trình chuẩn suy ra tâm $I(8; -1; 0)$, bán kính $R = \\sqrt{25} = 5$, đường kính $2R = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Mở rộng 30%",
      "Đúng/Sai"
    ]
  },
  {
    "id": "Q_EXT_TOAN_OXYZ_PT_09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Hình học Oxyz tổng hợp",
    "type": "short_answer",
    "level": "van_dung",
    "content": "[Mở rộng Hình học Oxyz tổng hợp] Tìm giá trị lớn nhất của hàm số $y = 3x + 4$ trên đoạn $[0; 9]$.",
    "shortAnswerKey": "31",
    "explanation": "Hàm số bậc nhất có hệ số góc $a = 3 > 0$ nên đồng biến trên $[0; 9]$, suy ra $\\max y = y(9) = 3\\cdot9 + 4 = 31$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Mở rộng 30%",
      "Trả lời ngắn"
    ]
  },
  {
    "id": "Q_EXT_TOAN_OXYZ_PT_10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_OXYZ_PT",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Hình học Oxyz tổng hợp",
    "type": "short_answer",
    "level": "van_dung",
    "content": "[Mở rộng Hình học Oxyz tổng hợp] Tìm giá trị lớn nhất của hàm số $y = 3x + 4$ trên đoạn $[0; 10]$.",
    "shortAnswerKey": "34",
    "explanation": "Hàm số bậc nhất có hệ số góc $a = 3 > 0$ nên đồng biến trên $[0; 10]$, suy ra $\\max y = y(10) = 3\\cdot10 + 4 = 34$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Mở rộng 30%",
      "Trả lời ngắn"
    ]
  },
  {
    "id": "Q_EXT_TOAN_XACSUAT_12_01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Xác suất toàn phần & Bayes mở rộng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Xác suất toàn phần & Bayes mở rộng] Cho biểu thức $P = \\int_0^{2} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $8$",
      "B. $10$",
      "C. $7$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{2} = 2^2 + 2\\cdot2 = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Xác suất toàn phần & Bayes mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_XACSUAT_12_02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Xác suất toàn phần & Bayes mở rộng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Xác suất toàn phần & Bayes mở rộng] Cho biểu thức $P = \\int_0^{3} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $15$",
      "B. $17$",
      "C. $14$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{3} = 3^2 + 2\\cdot3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Xác suất toàn phần & Bayes mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_XACSUAT_12_03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Xác suất toàn phần & Bayes mở rộng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Xác suất toàn phần & Bayes mở rộng] Cho biểu thức $P = \\int_0^{4} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $24$",
      "B. $26$",
      "C. $23$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{4} = 4^2 + 2\\cdot4 = 24$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Xác suất toàn phần & Bayes mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_XACSUAT_12_04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Xác suất toàn phần & Bayes mở rộng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Xác suất toàn phần & Bayes mở rộng] Cho biểu thức $P = \\int_0^{5} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $35$",
      "B. $37$",
      "C. $34$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{5} = 5^2 + 2\\cdot5 = 35$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Xác suất toàn phần & Bayes mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_XACSUAT_12_05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Xác suất toàn phần & Bayes mở rộng",
    "type": "choice",
    "level": "van_dung",
    "content": "[Mở rộng Xác suất toàn phần & Bayes mở rộng] Cho biểu thức $P = \\int_0^{6} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $48$",
      "B. $50$",
      "C. $47$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{6} = 6^2 + 2\\cdot6 = 48$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Xác suất toàn phần & Bayes mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_XACSUAT_12_06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Xác suất toàn phần & Bayes mở rộng",
    "type": "choice",
    "level": "van_dung",
    "content": "[Mở rộng Xác suất toàn phần & Bayes mở rộng] Cho biểu thức $P = \\int_0^{7} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $63$",
      "B. $65$",
      "C. $62$",
      "D. $16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{7} = 7^2 + 2\\cdot7 = 63$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Xác suất toàn phần & Bayes mở rộng"
    ]
  },
  {
    "id": "Q_EXT_TOAN_XACSUAT_12_07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Xác suất toàn phần & Bayes mở rộng",
    "type": "true_false",
    "level": "van_dung",
    "content": "[Mở rộng Xác suất toàn phần & Bayes mở rộng] Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 7)^2 + (y + 1)^2 + z^2 = 25$. Xét tính Đúng/Sai:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Tâm mặt cầu là $I(7; -1; 0)$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Bán kính mặt cầu là $R = 5$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Mặt cầu đi qua điểm $A(0; 0; 0)$ với mọi $m$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Đường kính mặt cầu bằng $10$.",
        "isCorrect": true
      }
    ],
    "explanation": "Từ phương trình chuẩn suy ra tâm $I(7; -1; 0)$, bán kính $R = \\sqrt{25} = 5$, đường kính $2R = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Mở rộng 30%",
      "Đúng/Sai"
    ]
  },
  {
    "id": "Q_EXT_TOAN_XACSUAT_12_08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Xác suất toàn phần & Bayes mở rộng",
    "type": "true_false",
    "level": "van_dung",
    "content": "[Mở rộng Xác suất toàn phần & Bayes mở rộng] Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 8)^2 + (y + 1)^2 + z^2 = 25$. Xét tính Đúng/Sai:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Tâm mặt cầu là $I(8; -1; 0)$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Bán kính mặt cầu là $R = 5$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Mặt cầu đi qua điểm $A(0; 0; 0)$ với mọi $m$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Đường kính mặt cầu bằng $10$.",
        "isCorrect": true
      }
    ],
    "explanation": "Từ phương trình chuẩn suy ra tâm $I(8; -1; 0)$, bán kính $R = \\sqrt{25} = 5$, đường kính $2R = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Mở rộng 30%",
      "Đúng/Sai"
    ]
  },
  {
    "id": "Q_EXT_TOAN_XACSUAT_12_09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Xác suất toàn phần & Bayes mở rộng",
    "type": "short_answer",
    "level": "van_dung",
    "content": "[Mở rộng Xác suất toàn phần & Bayes mở rộng] Tìm giá trị lớn nhất của hàm số $y = 3x + 4$ trên đoạn $[0; 9]$.",
    "shortAnswerKey": "31",
    "explanation": "Hàm số bậc nhất có hệ số góc $a = 3 > 0$ nên đồng biến trên $[0; 9]$, suy ra $\\max y = y(9) = 3\\cdot9 + 4 = 31$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Mở rộng 30%",
      "Trả lời ngắn"
    ]
  },
  {
    "id": "Q_EXT_TOAN_XACSUAT_12_10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_XACSUAT_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Xác suất toàn phần & Bayes mở rộng",
    "type": "short_answer",
    "level": "van_dung",
    "content": "[Mở rộng Xác suất toàn phần & Bayes mở rộng] Tìm giá trị lớn nhất của hàm số $y = 3x + 4$ trên đoạn $[0; 10]$.",
    "shortAnswerKey": "34",
    "explanation": "Hàm số bậc nhất có hệ số góc $a = 3 > 0$ nên đồng biến trên $[0; 10]$, suy ra $\\max y = y(10) = 3\\cdot10 + 4 = 34$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Mở rộng 30%",
      "Trả lời ngắn"
    ]
  },
  {
    "id": "Q_EXT_TOAN_MULOG_01",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Mũ và Lôgarit vận dụng cao",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Mũ và Lôgarit vận dụng cao] Cho biểu thức $P = \\int_0^{2} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $8$",
      "B. $10$",
      "C. $7$",
      "D. $6$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{2} = 2^2 + 2\\cdot2 = 8$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Mũ và Lôgarit vận dụng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_MULOG_02",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Mũ và Lôgarit vận dụng cao",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Mũ và Lôgarit vận dụng cao] Cho biểu thức $P = \\int_0^{3} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $15$",
      "B. $17$",
      "C. $14$",
      "D. $8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{3} = 3^2 + 2\\cdot3 = 15$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Mũ và Lôgarit vận dụng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_MULOG_03",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Mũ và Lôgarit vận dụng cao",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Mũ và Lôgarit vận dụng cao] Cho biểu thức $P = \\int_0^{4} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $24$",
      "B. $26$",
      "C. $23$",
      "D. $10$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{4} = 4^2 + 2\\cdot4 = 24$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Mũ và Lôgarit vận dụng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_MULOG_04",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Mũ và Lôgarit vận dụng cao",
    "type": "choice",
    "level": "thong_hieu",
    "content": "[Mở rộng Mũ và Lôgarit vận dụng cao] Cho biểu thức $P = \\int_0^{5} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $35$",
      "B. $37$",
      "C. $34$",
      "D. $12$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{5} = 5^2 + 2\\cdot5 = 35$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Mũ và Lôgarit vận dụng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_MULOG_05",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Mũ và Lôgarit vận dụng cao",
    "type": "choice",
    "level": "van_dung",
    "content": "[Mở rộng Mũ và Lôgarit vận dụng cao] Cho biểu thức $P = \\int_0^{6} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $48$",
      "B. $50$",
      "C. $47$",
      "D. $14$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{6} = 6^2 + 2\\cdot6 = 48$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Mũ và Lôgarit vận dụng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_MULOG_06",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Mũ và Lôgarit vận dụng cao",
    "type": "choice",
    "level": "van_dung",
    "content": "[Mở rộng Mũ và Lôgarit vận dụng cao] Cho biểu thức $P = \\int_0^{7} (2x + 2)\\,dx$. Giá trị của $P$ là:",
    "options": [
      "A. $63$",
      "B. $65$",
      "C. $62$",
      "D. $16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P = [x^2 + 2x]_0^{7} = 7^2 + 2\\cdot7 = 63$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Mở rộng 30%",
      "Mũ và Lôgarit vận dụng cao"
    ]
  },
  {
    "id": "Q_EXT_TOAN_MULOG_07",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Mũ và Lôgarit vận dụng cao",
    "type": "true_false",
    "level": "van_dung",
    "content": "[Mở rộng Mũ và Lôgarit vận dụng cao] Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 7)^2 + (y + 1)^2 + z^2 = 25$. Xét tính Đúng/Sai:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Tâm mặt cầu là $I(7; -1; 0)$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Bán kính mặt cầu là $R = 5$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Mặt cầu đi qua điểm $A(0; 0; 0)$ với mọi $m$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Đường kính mặt cầu bằng $10$.",
        "isCorrect": true
      }
    ],
    "explanation": "Từ phương trình chuẩn suy ra tâm $I(7; -1; 0)$, bán kính $R = \\sqrt{25} = 5$, đường kính $2R = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Mở rộng 30%",
      "Đúng/Sai"
    ]
  },
  {
    "id": "Q_EXT_TOAN_MULOG_08",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Mũ và Lôgarit vận dụng cao",
    "type": "true_false",
    "level": "van_dung",
    "content": "[Mở rộng Mũ và Lôgarit vận dụng cao] Trong không gian $Oxyz$, cho mặt cầu $(S): (x - 8)^2 + (y + 1)^2 + z^2 = 25$. Xét tính Đúng/Sai:",
    "propositions": [
      {
        "id": "p1",
        "text": "a) Tâm mặt cầu là $I(8; -1; 0)$.",
        "isCorrect": true
      },
      {
        "id": "p2",
        "text": "b) Bán kính mặt cầu là $R = 5$.",
        "isCorrect": true
      },
      {
        "id": "p3",
        "text": "c) Mặt cầu đi qua điểm $A(0; 0; 0)$ với mọi $m$.",
        "isCorrect": false
      },
      {
        "id": "p4",
        "text": "d) Đường kính mặt cầu bằng $10$.",
        "isCorrect": true
      }
    ],
    "explanation": "Từ phương trình chuẩn suy ra tâm $I(8; -1; 0)$, bán kính $R = \\sqrt{25} = 5$, đường kính $2R = 10$.",
    "accessTier": "free",
    "status": "published",
    "points": 1.0,
    "tags": [
      "Mở rộng 30%",
      "Đúng/Sai"
    ]
  },
  {
    "id": "Q_EXT_TOAN_MULOG_09",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Mũ và Lôgarit vận dụng cao",
    "type": "short_answer",
    "level": "van_dung",
    "content": "[Mở rộng Mũ và Lôgarit vận dụng cao] Tìm giá trị lớn nhất của hàm số $y = 3x + 4$ trên đoạn $[0; 9]$.",
    "shortAnswerKey": "31",
    "explanation": "Hàm số bậc nhất có hệ số góc $a = 3 > 0$ nên đồng biến trên $[0; 9]$, suy ra $\\max y = y(9) = 3\\cdot9 + 4 = 31$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Mở rộng 30%",
      "Trả lời ngắn"
    ]
  },
  {
    "id": "Q_EXT_TOAN_MULOG_10",
    "subjectId": "toan",
    "grade": 12,
    "chapterId": "TOAN_MULOG",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Mũ và Lôgarit vận dụng cao",
    "type": "short_answer",
    "level": "van_dung",
    "content": "[Mở rộng Mũ và Lôgarit vận dụng cao] Tìm giá trị lớn nhất của hàm số $y = 3x + 4$ trên đoạn $[0; 10]$.",
    "shortAnswerKey": "34",
    "explanation": "Hàm số bậc nhất có hệ số góc $a = 3 > 0$ nên đồng biến trên $[0; 10]$, suy ra $\\max y = y(10) = 3\\cdot10 + 4 = 34$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.5,
    "tags": [
      "Mở rộng 30%",
      "Trả lời ngắn"
    ]
  },
  {
    "id": "Q_LY_001",
    "subjectId": "ly",
    "grade": 12,
    "chapterId": "LI_NHIET_12",
    "lessonId": "BG_LI_NH_03",
    "sourceType": "lesson",
    "topic": "Nội năng & Định luật I NĐLH",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Hệ thức đúng của Định luật I Nhiệt động lực học là:",
    "options": [
      "A. $\\Delta U = A + Q$",
      "B. $\\Delta U = A - Q$",
      "C. $\\Delta U = Q - A$",
      "D. $\\Delta U = A\\cdot Q$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Độ biến thiên nội năng của hệ bằng tổng công và nhiệt lượng mà hệ nhận được: $\\Delta U = A + Q$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nội năng & Định luật I NĐLH"
    ]
  },
  {
    "id": "Q_LY_002",
    "subjectId": "ly",
    "grade": 12,
    "chapterId": "LI_NHIET_12",
    "lessonId": "BG_LI_NH_05",
    "sourceType": "lesson",
    "topic": "Nhiệt dung riêng",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Nhiệt lượng cần cung cấp để đun nóng $2\\text{ kg}$ nước ($c = 4200\\text{ J/(kg.K)}$) từ $20^\\circ\\text{C}$ lên $70^\\circ\\text{C}$ là:",
    "options": [
      "A. $420\\text{ kJ}$",
      "B. $210\\text{ kJ}$",
      "C. $840\\text{ kJ}$",
      "D. $105\\text{ kJ}$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$Q = mc\\Delta t = 2 \\cdot 4200 \\cdot (70 - 20) = 420000\\text{ J} = 420\\text{ kJ}$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Nhiệt dung riêng"
    ]
  },
  {
    "id": "Q_LY_003",
    "subjectId": "ly",
    "grade": 12,
    "chapterId": "LI_KHI_12",
    "lessonId": "BG_LI_KHI_02",
    "sourceType": "lesson",
    "topic": "Định luật Boyle",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong quá trình đẳng nhiệt của một lượng khí lí tưởng xác định, áp suất $p$ và thể tích $V$ liên hệ theo hệ thức:",
    "options": [
      "A. $pV = \\text{hằng số}$",
      "B. $p/V = \\text{hằng số}$",
      "C. $p + V = \\text{hằng số}$",
      "D. $pV^2 = \\text{hằng số}$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Theo định luật Boyle, ở nhiệt độ không đổi áp suất tỉ lệ nghịch với thể tích: $p_1V_1 = p_2V_2$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Định luật Boyle"
    ]
  },
  {
    "id": "Q_LY_004",
    "subjectId": "ly",
    "grade": 12,
    "chapterId": "LI_DT",
    "lessonId": "BG_LI_TT_03",
    "sourceType": "lesson",
    "topic": "Lực từ",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Một đoạn dây dài $0{,}5\\text{ m}$ mang dòng điện $4\\text{ A}$ đặt vuông góc với từ trường đều $B = 0{,}2\\text{ T}$. Độ lớn lực từ tác dụng lên đoạn dây là:",
    "options": [
      "A. $0{,}4\\text{ N}$",
      "B. $0{,}2\\text{ N}$",
      "C. $0{,}8\\text{ N}$",
      "D. $4\\text{ N}$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$F = BIL\\sin 90^\\circ = 0{,}2 \\cdot 4 \\cdot 0{,}5 = 0{,}4\\text{ N}$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Lực từ"
    ]
  },
  {
    "id": "Q_LY_005",
    "subjectId": "ly",
    "grade": 12,
    "chapterId": "LI_HN_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Phóng xạ hạt nhân",
    "type": "choice",
    "level": "van_dung",
    "content": "Một chất phóng xạ có chu kì bán rã $T$. Sau thời gian $t = 2T$, tỉ số giữa số hạt nhân còn lại và số hạt nhân ban đầu là:",
    "options": [
      "A. $1/4$",
      "B. $1/2$",
      "C. $3/4$",
      "D. $1/8$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$N/N_0 = 2^{-t/T} = 2^{-2} = 1/4$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Phóng xạ hạt nhân"
    ]
  },
  {
    "id": "Q_HOA_006",
    "subjectId": "hoa",
    "grade": 12,
    "chapterId": "HOA_HUUCO",
    "lessonId": "BG_HOA_HUUCO_01",
    "sourceType": "lesson",
    "topic": "Ester - Lipid",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Công thức phân tử của ethyl acetate là:",
    "options": [
      "A. $CH_3COOC_2H_5$",
      "B. $HCOOC_2H_5$",
      "C. $C_2H_5COOCH_3$",
      "D. $CH_3COOCH_3$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ethyl là gốc $-C_2H_5$, acetate là gốc $CH_3COO-$, ghép lại là $CH_3COOC_2H_5$.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Ester - Lipid"
    ]
  },
  {
    "id": "Q_HOA_007",
    "subjectId": "hoa",
    "grade": 12,
    "chapterId": "HOA_CARB_12",
    "lessonId": "BG_HOA_04",
    "sourceType": "lesson",
    "topic": "Carbohydrate",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Thuốc thử dùng để phân biệt dung dịch glucose và dung dịch fructose là:",
    "options": [
      "A. Nước bromine ($Br_2$)",
      "B. Thuốc thử Tollens",
      "C. $Cu(OH)_2$ ở nhiệt độ thường",
      "D. Dung dịch $NaOH$"
    ],
    "correctOptionIndex": 0,
    "explanation": "Glucose có nhóm $-CHO$ làm mất màu nước bromine, còn fructose không phản ứng với nước bromine.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Carbohydrate"
    ]
  },
  {
    "id": "Q_HOA_008",
    "subjectId": "hoa",
    "grade": 12,
    "chapterId": "HOA_NITRO_12",
    "lessonId": "BG_HOA_09",
    "sourceType": "lesson",
    "topic": "Amino acid",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Amino acid nào sau đây làm quỳ tím chuyển sang màu xanh?",
    "options": [
      "A. Lysine",
      "B. Glycine",
      "C. Alanine",
      "D. Glutamic acid"
    ],
    "correctOptionIndex": 0,
    "explanation": "Lysine có 2 nhóm $-NH_2$ và 1 nhóm $-COOH$ nên dung dịch có môi trường kiềm, làm quỳ tím hóa xanh.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Amino acid"
    ]
  },
  {
    "id": "Q_HOA_009",
    "subjectId": "hoa",
    "grade": 12,
    "chapterId": "HOA_PIN_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Pin điện hóa",
    "type": "choice",
    "level": "van_dung",
    "content": "Cho $E^\\circ_{Zn^{2+}/Zn} = -0{,}76\\text{ V}$ và $E^\\circ_{Cu^{2+}/Cu} = +0{,}34\\text{ V}$. Sức điện động chuẩn của pin Galvani $Zn-Cu$ bằng:",
    "options": [
      "A. $1{,}10\\text{ V}$",
      "B. $0{,}42\\text{ V}$",
      "C. $-1{,}10\\text{ V}$",
      "D. $0{,}76\\text{ V}$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$E^\\circ_{\\text{pin}} = E^\\circ_{\\text{cathode}} - E^\\circ_{\\text{anode}} = 0{,}34 - (-0{,}76) = 1{,}10\\text{ V}$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Pin điện hóa"
    ]
  },
  {
    "id": "Q_SINH_010",
    "subjectId": "sinh",
    "grade": 12,
    "chapterId": "SINH_PT_12",
    "lessonId": "BG_SINH_PT_01",
    "sourceType": "lesson",
    "topic": "Tái bản DNA",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Trong quá trình tái bản DNA, enzyme có chức năng nối các đoạn Okazaki lại với nhau là:",
    "options": [
      "A. Ligase",
      "B. Helicase",
      "C. RNA polymerase",
      "D. Restrictase"
    ],
    "correctOptionIndex": 0,
    "explanation": "Enzyme Ligase xúc tác hình thành liên kết phosphodiester nối các đoạn Okazaki trên mạch tổng hợp gián đoạn.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Tái bản DNA"
    ]
  },
  {
    "id": "Q_SINH_011",
    "subjectId": "sinh",
    "grade": 12,
    "chapterId": "SINH_DT",
    "lessonId": "BG_SINH_DT_02",
    "sourceType": "lesson",
    "topic": "Quy luật Mendel",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Phép lai $AaBb \\times AaBb$ (các gene phân li độc lập, trội hoàn toàn) cho đời con có tỉ lệ kiểu hình trội cả hai tính trạng ($A-B-$) là:",
    "options": [
      "A. $9/16$",
      "B. $3/16$",
      "C. $1/16$",
      "D. $6/16$"
    ],
    "correctOptionIndex": 0,
    "explanation": "$P(A-B-) = (3/4)\\cdot(3/4) = 9/16$.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Quy luật Mendel"
    ]
  },
  {
    "id": "Q_SINH_012",
    "subjectId": "sinh",
    "grade": 12,
    "chapterId": "SINH_TIENHOA_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Tiến hóa hiện đại",
    "type": "choice",
    "level": "van_dung",
    "content": "Nhân tố tiến hóa nào sau đây quy định chiều hướng tiến hóa?",
    "options": [
      "A. Chọn lọc tự nhiên",
      "B. Đột biến",
      "C. Phiêu bạt di truyền",
      "D. Giao phối không ngẫu nhiên"
    ],
    "correctOptionIndex": 0,
    "explanation": "Chọn lọc tự nhiên tác động trực tiếp lên kiểu hình, giữ lại cá thể thích nghi và quy định chiều hướng tiến hóa.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Tiến hóa hiện đại"
    ]
  },
  {
    "id": "Q_SU_013",
    "subjectId": "su",
    "grade": 12,
    "chapterId": "SU_TG",
    "lessonId": "BG_SU_01",
    "sourceType": "lesson",
    "topic": "Liên hợp quốc",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Hiến chương Liên hợp quốc chính thức có hiệu lực vào ngày tháng năm nào?",
    "options": [
      "A. 24/10/1945",
      "B. 02/09/1945",
      "C. 08/08/1967",
      "D. 31/12/2015"
    ],
    "correctOptionIndex": 0,
    "explanation": "Ngày 24/10/1945 Hiến chương Liên hợp quốc chính thức có hiệu lực và trở thành Ngày Liên hợp quốc.",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Liên hợp quốc"
    ]
  },
  {
    "id": "Q_SU_014",
    "subjectId": "su",
    "grade": 12,
    "chapterId": "SU_VN",
    "lessonId": "BG_SU_07",
    "sourceType": "lesson",
    "topic": "Kháng chiến chống Pháp",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Chiến thắng quân sự nào năm 1954 buộc thực dân Pháp phải kí Hiệp định Giơ-ne-vơ?",
    "options": [
      "A. Chiến thắng Điện Biên Phủ",
      "B. Chiến thắng Việt Bắc 1947",
      "C. Chiến thắng Biên giới 1950",
      "D. Chiến dịch Hồ Chí Minh"
    ],
    "correctOptionIndex": 0,
    "explanation": "Chiến thắng lịch sử Điện Biên Phủ (7/5/1954) đập tan kế hoạch Na-va, buộc Pháp kí Hiệp định Giơ-ne-vơ.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Kháng chiến chống Pháp"
    ]
  },
  {
    "id": "Q_SU_015",
    "subjectId": "su",
    "grade": 12,
    "chapterId": "SU_DOIMOI_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Công cuộc Đổi mới",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Đường lối Đổi mới đất nước ở Việt Nam được khởi xướng tại Đại hội đại biểu toàn quốc lần thứ mấy của Đảng?",
    "options": [
      "A. Đại hội VI (12/1986)",
      "B. Đại hội IV (1976)",
      "C. Đại hội V (1982)",
      "D. Đại hội VII (1991)"
    ],
    "correctOptionIndex": 0,
    "explanation": "Đại hội VI (tháng 12/1986) mở đầu công cuộc Đổi mới toàn diện ở Việt Nam.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Công cuộc Đổi mới"
    ]
  },
  {
    "id": "Q_DIA_016",
    "subjectId": "dia",
    "grade": 12,
    "chapterId": "DI_TN",
    "lessonId": "BG_DIA_01",
    "sourceType": "lesson",
    "topic": "Vị trí địa lí Việt Nam",
    "type": "choice",
    "level": "nhan_biet",
    "content": "Việt Nam nằm hoàn toàn trong múi giờ số mấy theo giờ quốc tế (GMT)?",
    "options": [
      "A. Múi giờ số 7",
      "B. Múi giờ số 6",
      "C. Múi giờ số 8",
      "D. Múi giờ số 9"
    ],
    "correctOptionIndex": 0,
    "explanation": "Lãnh thổ Việt Nam nằm hoàn toàn trong múi giờ số 7 (kinh tuyến trục 105°Đ).",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vị trí địa lí Việt Nam"
    ]
  },
  {
    "id": "Q_DIA_017",
    "subjectId": "dia",
    "grade": 12,
    "chapterId": "DI_VUNG_12",
    "lessonId": "BG_DIA_18",
    "sourceType": "lesson",
    "topic": "Tây Nguyên",
    "type": "choice",
    "level": "thong_hieu",
    "content": "Vùng kinh tế nào của Việt Nam là vùng duy nhất không giáp biển?",
    "options": [
      "A. Tây Nguyên",
      "B. Trung du và miền núi Bắc Bộ",
      "C. Đông Nam Bộ",
      "D. Đồng bằng sông Hồng"
    ],
    "correctOptionIndex": 0,
    "explanation": "Tây Nguyên là vùng kinh tế duy nhất ở nước ta không có đường bờ biển.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Tây Nguyên"
    ]
  },
  {
    "id": "Q_DIA_018",
    "subjectId": "dia",
    "grade": 12,
    "chapterId": "DI_VTQD_12",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Vùng kinh tế trọng điểm",
    "type": "choice",
    "level": "van_dung",
    "content": "Vùng kinh tế trọng điểm nào đóng góp tỉ trọng GDP lớn nhất cả nước hiện nay?",
    "options": [
      "A. Vùng kinh tế trọng điểm phía Nam",
      "B. Vùng kinh tế trọng điểm Bắc Bộ",
      "C. Vùng kinh tế trọng điểm miền Trung",
      "D. Vùng kinh tế trọng điểm ĐBSCL"
    ],
    "correctOptionIndex": 0,
    "explanation": "Vùng kinh tế trọng điểm phía Nam (hạt nhân là TP. Hồ Chí Minh) dẫn đầu cả nước về tỉ trọng GDP và thu hút FDI.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Vùng kinh tế trọng điểm"
    ]
  },
  {
    "id": "Q_ANH_019",
    "subjectId": "anh",
    "grade": 12,
    "chapterId": "ANH_U1_U2",
    "lessonId": "BG_ANH_U1_02",
    "sourceType": "lesson",
    "topic": "Past Simple vs Past Continuous",
    "type": "choice",
    "level": "nhan_biet",
    "content": "I _______ my homework when the power suddenly went out.",
    "options": [
      "A. was doing",
      "B. did",
      "C. have done",
      "D. am doing"
    ],
    "correctOptionIndex": 0,
    "explanation": "Hành động đang diễn ra trong quá khứ (was doing) bị một hành động khác xen vào (went out).",
    "accessTier": "public",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Past Simple vs Past Continuous"
    ]
  },
  {
    "id": "Q_ANH_020",
    "subjectId": "anh",
    "grade": 12,
    "chapterId": "ANH_U5_U6",
    "lessonId": "BG_ANH_U6_01",
    "sourceType": "lesson",
    "topic": "Causative Form",
    "type": "choice",
    "level": "thong_hieu",
    "content": "She had her laptop _______ by a professional technician yesterday.",
    "options": [
      "A. repaired",
      "B. repair",
      "C. to repair",
      "D. repairing"
    ],
    "correctOptionIndex": 0,
    "explanation": "Cấu trúc bị động truyền khiến: have + something + Vpp (repaired).",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Causative Form"
    ]
  },
  {
    "id": "Q_ANH_021",
    "subjectId": "anh",
    "grade": 12,
    "chapterId": "ANH_U9_U10",
    "lessonId": null,
    "sourceType": "extended",
    "topic": "Phrasal Verbs",
    "type": "choice",
    "level": "van_dung",
    "content": "It is hard to _______ the rapid pace of technological innovation nowadays.",
    "options": [
      "A. keep up with",
      "B. look down on",
      "C. run out of",
      "D. put up with"
    ],
    "correctOptionIndex": 0,
    "explanation": "'keep up with' nghĩa là bắt kịp, theo kịp tốc độ phát triển.",
    "accessTier": "free",
    "status": "published",
    "points": 0.25,
    "tags": [
      "Phrasal Verbs"
    ]
  }
];

/**
 * Sinh bộ đề luyện tập ngẫu nhiên chuẩn tỷ lệ 70% câu hỏi bài giảng + 30% câu hỏi mở rộng.
 */
export function assemblePracticeSet7030(
  pool: Question[],
  totalCount: number,
  filters?: { subjectId?: string; chapterId?: string; lessonId?: string }
): Question[] {
  const filtered = pool.filter((q) => {
    if (filters?.subjectId && q.subjectId !== filters.subjectId) return false;
    if (filters?.chapterId && q.chapterId !== filters.chapterId) return false;
    if (filters?.lessonId && q.lessonId && q.lessonId !== filters.lessonId) return false;
    return true;
  });
  const lessonPool = filtered.filter((q) => q.sourceType !== 'extended');
  const extendedPool = filtered.filter((q) => q.sourceType === 'extended');
  const shuffle = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };
  const lessonTarget = Math.round(totalCount * 0.7);
  const extendedTarget = Math.max(0, totalCount - lessonTarget);
  const pickedLesson = shuffle(lessonPool).slice(0, lessonTarget);
  const pickedExtended = shuffle(extendedPool).slice(0, extendedTarget);
  const combined = [...pickedLesson, ...pickedExtended];
  if (combined.length < totalCount) {
    const used = new Set(combined.map((q) => q.id));
    const rest = shuffle(filtered.filter((q) => !used.has(q.id))).slice(0, totalCount - combined.length);
    combined.push(...rest);
  }
  return shuffle(combined);
}
