# Scholyx AI Service (Python/FastAPI) — bước 1-2

Chạy: `pip install -r requirements.txt && cp .env.example .env && uvicorn app.main:app --port 8001`
Mọi endpoint (trừ /health) cần header `X-Internal-Key`.

| Endpoint                                                      | Việc                                             | Ghi DB                 |
| ------------------------------------------------------------- | ------------------------------------------------ | ---------------------- |
| POST /index/document `{ma_tai_lieu, file_path?}`              | tách đoạn + embedding → `tai_lieu_tri_thuc_doan` | Có (chỉ bảng \*\_doan) |
| POST /rag `{question, top_k, ma_mon?, ma_chu_de?, khoi_lop?}` | hỏi đáp một lượt có trích nguồn                  | Không                  |
| POST /chat `{question, history[], context_hint?}`             | chat nhiều lượt, PHP gửi lịch sử                 | Không                  |
| POST /quiz/from-document `{ma_tai_lieu, so_cau, muc_do?}`     | sinh câu hỏi NHÁP (`da_duyet:false`)             | Không                  |
| POST /quiz/generate                                           | sinh từ chunk tự cấp (gốc)                       | Không                  |

Phân chia quyền ghi: PHP giữ `tai_lieu_tri_thuc` (duyệt/thu hồi/so_doan), `phien_hoi_thoai`, `tin_nhan_ai`, `han_muc_ai_ngay`, `cau_hoi`. Python chỉ ghi `tai_lieu_tri_thuc_doan`.
Sau khi gọi /index/document thành công, PHP cập nhật `so_doan`, `lan_lap_chi_muc_cuoi`.
Đổi `EMBED_MODEL` ⇒ gọi lại /index/document cho mọi tài liệu (chỉ đoạn cùng `embedding_model` mới được truy xuất).
