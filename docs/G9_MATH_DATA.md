# G9 — Chuẩn nội dung toán học và quy trình bảo trì

## Kết luận

**PARTIAL.** Bản G8 đã xử lý trình bày, nhưng seed cũ vẫn chứa công thức không có dấu phân cách hoặc dùng ký hiệu Unicode/ASCII chưa phải LaTeX. CMS trước đây chỉ kiểm tra ID/kích thước, còn luồng Gemini có thể lưu phản hồi chưa được kiểm tra định dạng. G9 bổ sung cổng kiểm tra backend và quy trình rà soát của người vận hành. Không deploy, không ghi production, không thay đổi schema hoặc lockfile.

## Luồng dữ liệu và hợp đồng API

- **CMS hiện tại → `CmsService` → `MathContent` → transaction → `cms_documents` và luồng đồng bộ có sẵn.** Nếu có trường cần xác nhận, trả HTTP 400 `MATH_CONTENT_REVIEW_REQUIRED` với đường dẫn trường; giữ nguyên phần nhập và không ghi một phần. Lesson/RAG vẫn đồng bộ sang bảng nghiệp vụ như trước. Câu hỏi CMS hiện lưu JSON trong `cms_documents`; source gốc không đồng bộ sang `cau_hoi`. Không bổ sung đồng bộ hoặc cấu trúc quản trị mới trong G9. Nút Excel/CSV cũ chỉ hiển thị thông báo mô phỏng; không tìm thấy đường import thực để nối validator. Công cụ hỗ trợ ngoài ứng dụng ghi SQL trực tiếp phải tuân thủ hợp đồng này và chạy audit sau khi nạp vào DB mới, không dùng seed để cập nhật DB hiện hữu.
- **Gemini/RAG → `AIService` → `MathContent` → lưu lịch sử.** Prompt dùng cùng quy ước. Phản hồi Gemini thuộc nhóm cần rà soát không được lưu; thử nhánh RAG hiện có, nếu vẫn không đạt thì trả thông báo để hỏi lại. Không tự động tạo câu hỏi đã duyệt hay ghi vào ngân hàng. Nội dung chat do người dùng nhập là dữ liệu gốc, không sửa. Đây là kiểm tra cấu trúc, không phải đánh giá đúng/sai học thuật hoặc kiểm tra đầy đủ mọi lệnh TeX.
- **Seed/legacy → PostgreSQL → API đọc → G8 `RichLessonContent`.** Không bọc lại công thức khi serialize API hoặc khi render. Trình quản trị hiện có dùng chính renderer G8 để xem trước phần thân, không thay cho validator. G9 không đổi dữ liệu snapshot bài thi, lịch sử chấm hoặc truy cập API.
- **Trường nội dung:** `content`/`noi_dung`, `explanation`/`loi_giai`, `options[]`/`du_lieu_cau_hoi.phuong_an[]`, `propositions[].text`/`du_lieu_cau_hoi.menh_de[].text|noi_dung`, nội dung bài học/tóm tắt/công thức cốt lõi và `contentSnippet` của RAG. Tiêu đề, ID, tag, cấu hình, `dap_an_dung`, đơn vị và đáp án chấm điểm không đi qua chuẩn hóa. Giữ thứ tự mảng, tên key, kiểu dữ liệu và metadata.

## Quy ước nhập

Dùng Markdown; công thức cùng dòng viết `$…$`, công thức đứng riêng viết `$$…$$` (có thể tách dấu mở/đóng thành dòng riêng). Viết `\$` cho từng dấu đô la không dùng làm delimiter. Trong JSON phải escape theo JSON, ví dụ `{"content":"$\\frac{1}{2}$"}`. Không bọc mã định danh, mã nguồn Markdown hay toàn bộ câu văn bằng dấu `$`.

- `CANONICAL`: giữ nguyên từng ký tự.
- `NEEDS_NORMALIZATION`: chỉ đổi delimiter LaTeX rõ ràng (`\(…\)`/`\[…\]`) hoặc bọc biểu thức ASCII đơn giản chiếm toàn bộ trường đã xác nhận thuộc Toán; không đổi token biểu thức. Kết quả có đường dẫn, nội dung trước/sau. Các đề mục có độ phức tạp cao cần người soạn đặt delimiter.
- `AMBIGUOUS_OR_INVALID`: dấu không khớp, nhóm LaTeX mất cân bằng, dữ liệu JSON sai kiểu hoặc dấu hiệu toán lẫn văn bản chưa xác định ranh giới. Không ghi đè. Đường dẫn và lý do dùng để sửa trong quy trình hiện có. `NO_MATH_MARKER` trong báo cáo chỉ nghĩa là không phát hiện dấu hiệu, không khẳng định nội dung không liên quan đến toán.

## Audit, cập nhật và hoàn tác

Chạy từ root Scholyx. Cần PHP CLI và PDO pgsql. Dùng DSN tới **DB test/bản sao**; script không đọc `.env` Laravel. Không đặt mật khẩu trực tiếp vào lệnh hoặc báo cáo. Dùng tài khoản chỉ đọc cho audit, tài khoản bảo trì đã phê duyệt khi ghi.

```sh
export SCHOLYX_MATH_DSN='pgsql:host=127.0.0.1;port=5432;dbname=scholyx_g9_test'
export SCHOLYX_MATH_DB_USER='your_test_user'
php scripts/math-content.php audit /absolute/path/g9-report.json
```

Lệnh audit chỉ đọc và tạo file mới với quyền hạn chế. Báo cáo có danh sách bản ghi, trạng thái, vấn đề và trước/sau đối với các trường đủ điều kiện. Giữ file nội bộ; không đưa báo cáo DB khách hàng vào Git. Sau khi sao lưu DB và duyệt diff cụ thể, dùng chính SHA-256 mà lệnh audit in ra. Mỗi lần chỉ cập nhật một `kind` (`questions`, `lessons`, `rag`) và một ID được báo cáo là `writable`. Báo cáo gắn với phiên PostgreSQL, chạy lại audit sau khi PostgreSQL restart.

```sh
export SCHOLYX_MATH_WRITE_DATABASE='scholyx_g9_test'
php scripts/math-content.php apply /absolute/path/g9-report.json '<sha256>' questions '<id>'
php scripts/math-content.php rollback /absolute/path/g9-report.json '<sha256>' questions '<id>'
```

Script khóa bản ghi trong transaction, kiểm tra hash, đúng DB, giá trị trước/sau và tái phân loại trước khi ghi. JSONB chỉ đổi đường dẫn chuỗi bằng `jsonb_set`. Nếu CMS có bản ghi cùng loại/ID, dữ liệu AI lịch sử hoặc dữ liệu mơ hồ, audit báo để xử lý thủ công, không cập nhật tự động. Lặp lại `apply`/`rollback` trên cùng trạng thái cho kết quả 0 thay đổi. `ON CONFLICT DO NOTHING` trong seed không phải migration dữ liệu hiện hữu.

## Bằng chứng audit và kiểm thử

PostgreSQL 16 cục bộ, hai DB mới nạp SQL khởi tạo trước/sau G9. Không đếm fixture cập nhật thử vào số liệu baseline.

| Dữ liệu | Tổng (49 câu + 5 bài) | Chuẩn có toán | Có thể tự đổi cả bản ghi | Cần rà soát | Không phát hiện dấu hiệu toán |
| ------- | --------------------: | ------------: | -----------------------: | ----------: | ----------------------------: |
| Seed cũ |                    54 |             0 |                        0 |          34 |                            20 |
| Seed G9 |                    54 |            11 |                        0 |          23 |                            20 |

Các DB trên không có bản ghi CMS, RAG hay lịch sử AI để đo. Seed G9 sửa 11 câu Toán (gồm sáu mã nêu trong yêu cầu). Kiểm tra `dap_an_dung`, ID và dạng của cả 49 câu cho kết quả khớp. Đọc trực tiếp PostgreSQL rồi render qua pipeline React Markdown/KaTeX: 54 công thức trong 34 trường thuộc 11 câu, không có lỗi parse KaTeX. Chỉ 1 bản ghi fixture trên DB test được cập nhật qua CLI và hoàn tác; không có bản ghi production được cập nhật và không biết số lượng production chưa kiểm tra.

- `php backend/tests/Unit/math-content-check.php`: 32 ca văn bản + 5 kịch bản trường/cấu trúc, đạt. `php -l` trên mã PHP thay đổi: đạt.
- PostgreSQL: dry-run, hash sai bị từ chối, apply 1 rồi 0, rollback 1 rồi 0. Đã xác nhận thứ tự phương án, kiểu object JSONB, số lớn và đáp án không đổi trong fixture.
- Frontend: `npm run lint`, `npm run build`, registry/content/review **26/26**, KaTeX unit **24/24**, Chromium **7/7** (gồm preview CMS và giữ nguyên nội dung khi API từ chối, với API mô phỏng). Cảnh báo kích thước bundle đã có từ G8.
- **Chưa chạy bộ HTTP integration Laravel**: Composer lock yêu cầu PHP ≥ 8.4.1 ở các package Symfony; sandbox kiểm thử dùng PHP 8.3.6. Không đổi dependency để vượt qua giới hạn. Chưa gọi Gemini thật hoặc nghiệm thu toàn bộ các màn đăng nhập với API thật.

| Nhóm nghiệm thu     | Trạng thái | Bằng chứng/giới hạn                                                                             |
| ------------------- | ---------- | ----------------------------------------------------------------------------------------------- |
| A — Chuẩn dữ liệu   | PASS       | Hợp đồng và test idempotent/JSON lồng.                                                          |
| B — Backend         | PARTIAL    | Có cổng CMS/AI; chưa xác minh qua HTTP Laravel trong sandbox.                                   |
| C — AI và import    | PARTIAL    | Có prompt và validation; còn seed cần duyệt, không có import thật, chưa chạy Gemini.            |
| D — Database cũ     | PARTIAL    | Audit 54 bản ghi seed và thử rollback; chưa có DB vận hành.                                     |
| E — API và frontend | PARTIAL    | Không đổi schema API đọc, dùng renderer G8, test CMS; chưa nghiệm thu mọi màn với backend thật. |
| F — Kiểm thử        | PARTIAL    | Unit, build, Chromium, PostgreSQL CLI đạt; HTTP Laravel chưa chạy.                              |
| G — Quản trị        | PASS       | Dùng panel CMS hiện có; không thêm module, trang hoặc menu.                                     |
