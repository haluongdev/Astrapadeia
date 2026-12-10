// Dữ liệu đề thi tốt nghiệp THPT thật các năm (tách file riêng để QTND dễ quản lý)
// Đồng bộ với backend/storage/app/curriculum/past_national_exams.json
import type { Exam } from '../../types';

export const PAST_NATIONAL_EXAMS: Exam[] = [
  {
    "id": "EXAM_THPT_TOAN_2025",
    "title": "Đề Thi Chính Thức Tốt Nghiệp THPT 2025 - Môn Toán (Mã 101)",
    "code": "THPT-TOAN-2025",
    "subjectId": "toan",
    "grade": 12,
    "year": 2025,
    "durationMinutes": 90,
    "maxScore": 10,
    "accessTier": "public",
    "status": "published",
    "isStandardTHPT": true,
    "description": "Đề thi tổng hợp kiến thức Toán lớp 12 chính thức năm 2025 gồm 3 phần: Trắc nghiệm nhiều lựa chọn, Đúng/Sai 4 ý và Trả lời ngắn.",
    "parts": [
      {
        "id": "p1",
        "title": "PHẦN I: Câu trắc nghiệm nhiều phương án lựa chọn",
        "description": "Mỗi câu chọn một phương án đúng nhất (0,25 điểm/câu).",
        "questionIds": [
          "Q_BG_TOAN_KSHS_01_L01",
          "Q_BG_TOAN_KSHS_02_L01",
          "Q_BG_TOAN_KSHS_03_L01",
          "Q_BG_TOAN_HHKG_01_L01",
          "Q_BG_TOAN_NT_01_L01",
          "Q_BG_TOAN_OXYZ_01_L01",
          "Q_BG_TOAN_XS_01_L01",
          "Q_BG_TOAN_MULOG_01_L01"
        ],
        "maxScore": 3.0
      },
      {
        "id": "p2",
        "title": "PHẦN II: Câu trắc nghiệm Đúng / Sai",
        "description": "Mỗi câu gồm 4 ý a, b, c, d. Điểm lũy tiến 0,1 - 0,25 - 0,5 - 1,0.",
        "questionIds": [
          "Q_BG_TOAN_KSHS_01_TF01",
          "Q_BG_TOAN_NT_01_TF01",
          "Q_BG_TOAN_OXYZ_01_TF01",
          "Q_BG_TOAN_XS_01_TF01"
        ],
        "maxScore": 4.0
      },
      {
        "id": "p3",
        "title": "PHẦN III: Câu trắc nghiệm trả lời ngắn",
        "description": "Thí sinh điền kết quả số vào ô trả lời (0,5 điểm/câu).",
        "questionIds": [
          "Q_BG_TOAN_KSHS_01_SA01",
          "Q_BG_TOAN_NT_01_SA01",
          "Q_BG_TOAN_OXYZ_01_SA01",
          "Q_BG_TOAN_XS_01_SA01"
        ],
        "maxScore": 3.0
      }
    ]
  },
  {
    "id": "EXAM_THPT_TOAN_2024",
    "title": "Đề Thi Chính Thức Tốt Nghiệp THPT 2024 - Môn Toán (Mã 104)",
    "code": "THPT-TOAN-2024",
    "subjectId": "toan",
    "grade": 12,
    "year": 2024,
    "durationMinutes": 90,
    "maxScore": 10,
    "accessTier": "public",
    "status": "published",
    "isStandardTHPT": true,
    "description": "Tuyển chọn câu hỏi cốt lõi từ đề thi chính thức THPT năm 2024 môn Toán, bám sát đầy đủ chuyên đề Giải tích & Oxyz.",
    "parts": [
      {
        "id": "p1",
        "title": "PHẦN I: Câu trắc nghiệm nhiều phương án lựa chọn",
        "description": "Các câu hỏi trọng tâm từ đề thi chính thức 2024.",
        "questionIds": [
          "Q_BG_TOAN_KSHS_01_L02",
          "Q_BG_TOAN_KSHS_03_L02",
          "Q_BG_TOAN_NT_02_L01",
          "Q_BG_TOAN_OXYZ_02_L01",
          "Q_BG_TOAN_TK_01_L01",
          "Q_BG_TOAN_MULOG_01_L02"
        ],
        "maxScore": 3.0
      },
      {
        "id": "p2",
        "title": "PHẦN II: Câu trắc nghiệm Đúng / Sai",
        "description": "Xét tính đúng sai cho từng mệnh đề.",
        "questionIds": [
          "Q_BG_TOAN_KSHS_02_TF01",
          "Q_BG_TOAN_OXYZ_02_TF01"
        ],
        "maxScore": 4.0
      },
      {
        "id": "p3",
        "title": "PHẦN III: Câu trắc nghiệm trả lời ngắn",
        "description": "Điền kết quả số chính xác.",
        "questionIds": [
          "Q_BG_TOAN_KSHS_02_SA01",
          "Q_BG_TOAN_NT_02_SA01"
        ],
        "maxScore": 3.0
      }
    ]
  },
  {
    "id": "EXAM_THPT_TOAN_2023",
    "title": "Đề Thi Chính Thức Tốt Nghiệp THPT 2023 - Môn Toán (Mã 102)",
    "code": "THPT-TOAN-2023",
    "subjectId": "toan",
    "grade": 12,
    "year": 2023,
    "durationMinutes": 90,
    "maxScore": 10,
    "accessTier": "free",
    "status": "published",
    "isStandardTHPT": true,
    "description": "Đề thi THPT Quốc gia năm 2023 môn Toán được chuẩn hóa theo cấu trúc luyện thi hiện hành.",
    "parts": [
      {
        "id": "p1",
        "title": "PHẦN I: Trắc nghiệm nhiều lựa chọn",
        "description": "Khảo sát hàm số, nguyên hàm tích phân và Oxyz.",
        "questionIds": [
          "Q_BG_TOAN_KSHS_04_L01",
          "Q_BG_TOAN_HHKG_02_L01",
          "Q_BG_TOAN_NT_03_L01",
          "Q_BG_TOAN_OXYZ_04_L01",
          "Q_BG_TOAN_OXYZ_05_L01"
        ],
        "maxScore": 5.0
      },
      {
        "id": "p2",
        "title": "PHẦN II: Đúng / Sai & Trả lời ngắn",
        "description": "Tổng hợp câu hỏi phân hóa từ đề 2023.",
        "questionIds": [
          "Q_BG_TOAN_NT_03_TF01",
          "Q_BG_TOAN_OXYZ_05_SA01"
        ],
        "maxScore": 5.0
      }
    ]
  },
  {
    "id": "EXAM_THPT_LY_2025",
    "title": "Đề Thi Chính Thức Tốt Nghiệp THPT 2025 - Môn Vật Lí (Mã 201)",
    "code": "THPT-LY-2025",
    "subjectId": "ly",
    "grade": 12,
    "year": 2025,
    "durationMinutes": 50,
    "maxScore": 10,
    "accessTier": "public",
    "status": "published",
    "isStandardTHPT": true,
    "description": "Đề thi Vật Lí lớp 12 chính thức năm 2025 gồm Vật lí nhiệt, Khí lí tưởng, Từ trường và Vật lí hạt nhân.",
    "parts": [
      {
        "id": "p1",
        "title": "PHẦN I: Trắc nghiệm khách quan Vật Lí 12",
        "description": "Gồm các chuyên đề trọng tâm trong đề thi thật.",
        "questionIds": [
          "Q_LY_001",
          "Q_LY_002",
          "Q_LY_003",
          "Q_LY_004",
          "Q_LY_005"
        ],
        "maxScore": 10.0
      }
    ]
  },
  {
    "id": "EXAM_THPT_HOA_2025",
    "title": "Đề Thi Chính Thức Tốt Nghiệp THPT 2025 - Môn Hóa Học (Mã 204)",
    "code": "THPT-HOA-2025",
    "subjectId": "hoa",
    "grade": 12,
    "year": 2025,
    "durationMinutes": 50,
    "maxScore": 10,
    "accessTier": "public",
    "status": "published",
    "isStandardTHPT": true,
    "description": "Đề thi Hóa Học lớp 12 chính thức năm 2025: Ester-Lipid, Carbohydrate, Amino acid, Pin điện & Kim loại.",
    "parts": [
      {
        "id": "p1",
        "title": "PHẦN I: Trắc nghiệm khách quan Hóa Học 12",
        "description": "Các câu hỏi chuẩn cấu trúc đề thi chính thức.",
        "questionIds": [
          "Q_HOA_006",
          "Q_HOA_007",
          "Q_HOA_008",
          "Q_HOA_009"
        ],
        "maxScore": 10.0
      }
    ]
  },
  {
    "id": "EXAM_THPT_ANH_2025",
    "title": "Đề Thi Chính Thức Tốt Nghiệp THPT 2025 - Môn Tiếng Anh (Mã 401)",
    "code": "THPT-ANH-2025",
    "subjectId": "anh",
    "grade": 12,
    "year": 2025,
    "durationMinutes": 50,
    "maxScore": 10,
    "accessTier": "public",
    "status": "published",
    "isStandardTHPT": true,
    "description": "Đề thi Tiếng Anh THPT năm 2025 bám sát từ vựng, ngữ pháp, cụm động từ và đọc hiểu lớp 12.",
    "parts": [
      {
        "id": "p1",
        "title": "PHẦN I: Ngữ pháp & Từ vựng trọng tâm",
        "description": "Tuyển chọn câu hỏi chính thức năm 2025.",
        "questionIds": [
          "Q_ANH_019",
          "Q_ANH_020",
          "Q_ANH_021"
        ],
        "maxScore": 10.0
      }
    ]
  }
];
