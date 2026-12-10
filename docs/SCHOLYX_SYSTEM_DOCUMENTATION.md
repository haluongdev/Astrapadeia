# Scholyx — tài liệu hệ thống

Đây là nguồn mô tả kỹ thuật hiện hành duy nhất. Nguồn xác thực implementation: [routes Laravel](../backend/routes/api.php), [SQL chuẩn](../database/scholyx_database.sql), cấu hình, lockfiles và test trong source. Tài liệu thiết kế gốc mô tả yêu cầu hoặc thiết kế lịch sử, không thay thế source.

## 1. Tổng quan

Scholyx hỗ trợ học và ôn thi THPT: danh mục môn/chủ đề, bài giảng, luyện tập, thi thử, theo dõi điểm và tiến độ, cá nhân hóa, quản trị nội dung và PRE. **Astrapeidia V2** là tên dùng trong bản frontend/branding nguồn; Scholyx vẫn được dùng cho tên kỹ thuật, khóa lưu trữ và backend. Không đổi tên ở G7. Các tác nhân là khách, học sinh, quản trị nội dung và quản trị hệ thống.

React SPA gọi JSON API Laravel/PHP; Laravel điều phối HTTP, service thực thi nghiệp vụ và repository làm việc với PostgreSQL. SSE dùng để trả kết quả hội thoại theo stream HTTP, không yêu cầu WebSocket để dùng các chức năng chính.

## 2. Công nghệ và phiên bản

| Thành phần | Khai báo / khóa | Môi trường kiểm chứng G7 |
|---|---|---|
| PHP / Composer | Composer khai báo PHP `^8.3`; `symfony/console` khóa `8.2.0` yêu cầu PHP `>=8.4.1` | PHP 8.4.28; Composer 2.11.3 |
| Laravel | `^13.17` → 13.44.1; Tinker `^3.0` → 3.2.0 | Laravel 13.44.1 |
| PHPUnit | `^11.5 \|\| ^12.5` → 12.5.45 | 12.5.45 |
| PostgreSQL | `pgsql`, JSONB/arrays, `pgcrypto`, `pg_trgm` | 16.15 trên Linux; PostgreSQL 17 không được kiểm chứng trong G7 |
| Node/npm | Đọc engine của Vite trong lock; dùng Node 22 đáp ứng yêu cầu | Node 22.23.5, npm 10.9.9 |
| React / React DOM, Vite, TypeScript | lock: React/DOM 19.3.1, Vite 8.3.5, TypeScript 7.0.2; Tailwind CSS 4.3.3 | lint/build/test bằng dependencies đã cài |

Không thay dependency hay lock, không dùng `--ignore-platform-reqs`.

## 3. Cấu trúc source

- `backend/public/` là web root; `bootstrap/app.php`, `bootstrap/providers.php`, `config/` cấu hình Laravel. `routes/` có API, web, console và channels. `app/Http/` chứa middleware, API controllers và helper tương thích input/JSON; `app/Auth/` chứa Guard/request principal; `app/Validation/` chứa các luật định dạng Laravel.
- `backend/app/Modules/` chứa 17 module; xem bảng dưới. `Providers/AppServiceProvider.php` đăng ký binding PDO và Guard/Gate. `Models/` có Account, Subject, Exam và VipPlan; Eloquent tồn tại nhưng không phải lớp thực thi chung của repository. `Events/` có `ScholyxRealtimeEvent`; `Jobs/ProcessAttemptAnalyticsJob.php` ghi activity và audit. `Services/Storage/` tích hợp Laravel Filesystem. `app/Shared/` có đúng 12 file PHP được kiểm kê ở mục 11.
- `frontend/src/`: `components`, `routes`, `context`, `services`, `types`, `utils`, `config`, `data`. URL API đặt qua `VITE_API_BASE_URL`, mặc định `http://localhost:4000`.
- `database/`: SQL chuẩn và các script SQL lịch sử trong `migrations/`, `seeds/`. Laravel migration nằm riêng ở `backend/database/migrations/`. `backend/tests/`: Unit, Feature, Integration, APIContract, Compatibility và probe SAPI. `scripts/`: lệnh hỗ trợ Windows và đóng gói. `Tai-Lieu-thiet-ke-he-thong/`: nguồn lịch sử (mục 15).

## 4. Backend Laravel

`public/index.php` nạp Composer và bootstrap. Laravel route `/api` gọi API controller rồi controller/service theo module. `NormalizeSubdirectoryPathMiddleware` hỗ trợ đường dẫn base/subdirectory và giữ JSON bag trước bước trim của Laravel. `ScholyxSecurityAndCorsMiddleware` áp preflight, kiểm tra body, request ID, CSRF, xác thực tùy chọn và security headers. Middleware route thực thi Guard/RBAC. Exception renderer đọc attributes/headers để lấy correlation ID, không parse lại body. Các route API không có cơ chế redirect login thay cho lỗi JSON.

Laravel `Request` và `JsonResponse` đã thay DTO HTTP cũ. `ScholyxRequestInput` giữ tách query/body, xử lý form và JSON cũ, kiểm soát giới hạn byte, decode route đúng hợp đồng. `ScholyxJsonResponse` giữ Unicode/slash, zero fraction, fallback `{}` và `application/json; charset=utf-8` cho đường JSON thành công; renderer lỗi giữ quy ước MIME riêng. Các CSV, download và SSE không dùng chung JSON helper thay cho response chuyên dụng.

Laravel container quản lý cấp dịch vụ và PDO. Không có router, connection pool hoặc transaction manager thứ hai trong Shared. Laravel quản lý cấu hình, storage disk, logging, queue và broadcast wiring. Mặc định **file cache / sync queue** (Migration Option 1); sync không phải worker nền. File tải về dùng URL ký và policy hiện hành. Broadcast event/channel có trong source; chưa kiểm chứng broker production.

## 5. Bản đồ module

Tên controller/service/repository bên dưới là class trong `app/Modules/<module>/` nếu không chỉ đường dẫn khác. Routes chính đều dưới `/api`; xem source để lấy HTTP verb và path chính xác. Các model Eloquent bên mục 3 cùng miền dữ liệu (Account–Auth/Admin, Subject–Course, Exam–Exam, VipPlan–Billing), không mặc định được dùng bởi từng module.

| Module | Controller → service → repository | API và trạng thái |
|---|---|---|
| Auth | AuthController → AuthService → Account, OneTimeCode, Session repositories | `/auth`: đăng ký, kích hoạt, reset, login/me/logout; bảo toàn phiên opaque, mail thực chưa thử |
| Admin | AdminController → AdminAccount/Invitation/Rbac services → AdminAccount/AccountLink/Rbac repositories | `/admin`: trạng thái tài khoản, mời/reset, vai trò/quyền; dùng audit; không đồng nhất với Gate override |
| Profile | ProfileController → ProfileService → ProfileRepository | `/profile`: hồ sơ, dữ liệu sở hữu và yêu cầu xóa; yêu cầu không tự xóa dữ liệu, export chưa gồm mọi lịch sử học |
| Course | CourseController → CourseService → CourseRepository | `/courses`: khóa, môn, chủ đề và ghi danh; trạng thái published, không dùng cờ môn bắt buộc như entitlement |
| Lesson | LessonController → LessonService → LessonRepository | `/lessons`: truy cập nội dung theo tier, tiến độ, yêu thích/ghi chú; lưu theo người học |
| Question | QuestionController → QuestionService → QuestionRepository | `/questions`: filter published, trả bản đã ẩn đáp án theo điều kiện hiện có |
| Practice | PracticeController → PracticeService → PracticeRepository | `/practice`: tạo/chọn câu, lưu nháp/khôi phục/nộp, sổ câu sai; dùng snapshot và kiểm tra quota |
| Exam | ExamController → ExamService → ExamRepository | `/exams`: danh mục, bắt đầu/nộp, kết quả, thống kê/bảng xếp hạng; điểm theo JSONB quy tắc đề |
| Attempt | AttemptController → AttemptService → AttemptRepository, gọi Practice/Exam khi ghi/chấm | `/attempts`: lượt làm, sở hữu, lưu đáp án và nộp; kiểm tra deadline |
| Grading | GradingController → GradingService/GradingRepository | `/grading`: queue, lịch sử, chấm lại có quyền; ghi audit và lưu điểm trong giao dịch |
| Progress | ProgressController → ProgressService → ProgressRepository, `Mastery` | `/progress`: dashboard, activity và mastery; đọc dữ liệu tiến độ theo tài khoản |
| Analytics | AnalyticsController → AnalyticsService → AnalyticsRepository và ProgressRepository | `/analytics`: timeline/nhóm nhận thức, không phải hệ thống BI bên ngoài |
| PersonalizedLearning | PersonalizedLearningController → PersonalizedLearningService/ComprehensiveReviewService → PersonalizedLearningRepository và module học | `/personalized-learning`: mục tiêu, countdown, review, lộ trình và trạng thái nhiệm vụ |
| Billing | BillingAdminController/StudentBillingController → BillingAdminService/StudentBillingService → hai repository cùng tên; `Gateways/PaymentWebhookService` | `/pre`, nhánh `/admin`, `/payments`: gói/giao dịch/demo/webhook; demo không thu tiền, cung cấp/gia hạn PRE theo giao dịch webhook hợp lệ |
| Cms | CmsController → CmsService → CmsRepository | `/cms`: quản trị document, đồng bộ bảng domain theo loại, archive và audit; không rewrite quy trình xuất bản |
| AI | AIController → AIService → AIRepository | `/ai`: trạng thái, chat stream, quota, lịch sử, phản hồi; có nhánh ngữ cảnh/guardrail và provider tùy config, không có tích hợp mới ở G7 |
| System | SystemController → SystemService → SystemRepository | Nhánh `/admin`: settings, audit JSON/CSV và xử lý yêu cầu dữ liệu; có audit cùng transaction |

Storage nằm ngoài 17 module: API controller và `StorageService`, `/storage` nhận field văn bản (`filename`, `content`, `visibility`), kiểm tra quyền và trả URL ký; không coi file multipart là field `content`. Health API tại `/api/health`, Artisan `scholyx:health`, health Laravel tại `/up`.

## 6. Hợp đồng API

117 mục `route:list --path=api` (gồm GET/HEAD khi khai báo GET); 92 mục có `auth:scholyx`. Routes đọc dùng GET; thao tác ghi dùng verb cụ thể trong route source (POST/PATCH/PUT/DELETE tùy endpoint). Không dùng số lượng route làm bằng chứng duy nhất. JSON thành công có shape từng endpoint; lỗi là `error`, `code`, có thể có `details`, và `X-Request-Id`. G1 giữ 400 cho JSON malformed/oversize; domain giữ 401/403/404/409 theo hợp đồng; Laravel route/method không tồn tại được ánh xạ legacy 404, lỗi không xác định trả 500 tổng quát.

CORS dùng origin allowlist cấu hình và credentials; tiền kiểm dùng OPTIONS. CSRF kiểm tra ngữ cảnh trình duyệt theo policy Origin/Sec-Fetch-Site, có ngoại lệ webhook để dùng kiểm tra chữ ký. Header bảo mật và request ID được thêm cả ở renderer lỗi. CSV audit giữ BOM UTF-8, filename và attachment; signed download giữ binary/headers. SSE `text/event-stream` phát tuần tự `token` rồi `done`, kết thúc EOF, không đổi lỗi trước khi stream từ JSON sang frame SSE.

## 7. Authentication, Session và RBAC

`Auth::extend('scholyx', …)` resolve `ScholyxGuard`. SPA gửi cookie `sx_session` nguyên token opaque, không mã hóa qua middleware và không ghi token vào JSON; PDO lookup theo SHA-256 trong `sessions`. TTL 12 giờ, idle 30 phút mặc định; `session_idle_minutes` hợp lệ 5–240 phút. Chỉ phiên của tài khoản active, không revoke, chưa hết hạn/idle mới hợp lệ. Guard lưu kết quả hoặc lỗi trên Request hiện tại, touch `last_seen_at` một lần khi hợp lệ. Optional auth không lộ lỗi hạ tầng thành danh tính; required auth fail closed. Logout ghi revoke và trả cookie hết hạn. Cookie HttpOnly, path `/`, SameSite=Lax; Secure theo production. Không Sanctum/Passport hoặc bảng session thứ hai.

RBAC nối `accounts`, `account_roles`, `roles`, `role_permissions`, `permissions`. Alias `admin → qtv`, `giao_vien → qtnd`, `hoc_sinh → student`; kiểm tra qua `scholyx.role`/`scholyx.permission` và repository. Gate có QTV override; không áp nó thay các kiểm tra quyền tường minh. Chi tiết permission theo routes và SQL RBAC.

## 8. Validation và bảo mật

G5 dùng `ScholyxFormat` qua Laravel Validator cho UUID theo regex legacy, role ID, CMS ID, hex token, OTP và chuỗi không rỗng có giới hạn. Không dùng rule mặc định khi semantics khác (ví dụ UUID, kiểu grade, ngày hoặc pagination). OTP sáu chữ số có thể có số 0 đầu; `activate` ép chuỗi trước kiểm tra, `resetPassword` kiểm tra kiểu gốc trước khi cast. `123456.0` đi tới lookup ở activate nhưng bị từ chối định dạng ở reset; không đồng nhất hai hành vi. `one_time_codes` dùng HMAC/hash, expiry 10 phút, tối đa 5 lần thử, phân tách purpose; ngưỡng OTP không phải auto-lock tài khoản vì nhập sai mật khẩu.

Secret OTP có fallback `SESSION_SECRET`, và fallback chỉ môi trường phát triển theo `Env` nếu không có secret. Không dùng fallback cho production. `Hash` cung cấp SHA-256, HMAC-SHA256, so sánh timing-safe, random token/OTP, Argon2id hoặc bcrypt khi thiếu Argon2id. Password verify giữ khả năng đọc hash hiện có. Cấu hình webhook/Storage dùng secret, không log token hay raw secrets. Giới hạn body raw 250.000 byte kiểm trước trim; PHP SAPI có thể không cung cấp raw multipart, nên vẫn cần cấu hình PHP `post_max_size` phù hợp. Các field text đã parse được giữ tách khỏi file. Webhook có kiểm tra chữ ký, amount, trạng thái, event replay và không kích hoạt qua giao dịch demo.

## 9. Database và repository

`DatabaseManager` sở hữu kết nối có tên `pgsql` (write PDO); `AppServiceProvider` bind `PDO::class` từ manager, không giữ PDO singleton riêng. `DatabaseConnection::getInstance()` dùng binding đó. `UnitOfWork` dùng Laravel transaction/savepoint, truyền đúng PDO vào callback/repositories và có thể lấy `pg_advisory_xact_lock` trên cùng phiên. Namespace khóa Practice/Exam, khóa tài khoản và hàm băm key được giữ nguyên. Ghi danh Course chuyển **điều phối** vào Laravel transaction trực tiếp, giữ cả kiểm tra khóa đã publish, `INSERT … RETURNING` và audit cùng phiên. G6 không chuyển toàn bộ repository sang Eloquent/Query Builder.

Giữ bind và NULL, row count, timestamp DB, ordering, fetch assoc, `RETURNING`, `ON CONFLICT` kể cả partial-index predicate, JSONB/array, SQLSTATE `23505`, CTE/window và `FOR UPDATE`. Không thay `execute()` bằng API có thể bọc lỗi/bind kiểu khác hoặc tự chạy lại DML mất kết nối. G6 Final Audit đối chiếu 67 phương thức (59 trong 18 repository và 8 trực tiếp), 0 A trực tiếp DML / 26 B adapter / 39 C giữ raw / 2 D cần thêm căn cứ nếu muốn đổi. Không mở lại quyết định này. Ma trận đầy đủ là bằng chứng lịch sử tại Git `c95f78b` và [bản audit G6](https://www.genspark.ai/api/files/s/5rhLVSsS), không phải một bản kiến trúc hiện hành thứ hai.

## 10. Schema PostgreSQL

SQL chuẩn là `database/scholyx_database.sql`; có cấu trúc và dữ liệu mẫu. Không trộn áp dụng các script migration/seed lịch sử vào DB đang có. Fixture G6/G7 có schema ứng dụng `public`: **51 bảng, 486 cột, 51 PK, 92 FK, 20 UNIQUE, 119 CHECK, 140 index (gồm 71 hỗ trợ PK/UNIQUE), 15 sequence, 5 view, 0 materialized view**. Đếm constraints từ catalog, không dựa trên số lần SQL khai báo. Bảng `laravel_migrations` là metadata có sẵn trong fixture; Option 1 migration không tạo bảng cache/jobs, không tạo/xóa `payment_webhook_events`.

| Nhóm | Quan hệ chính |
|---|---|
| Identity / quản trị | `accounts` → `sessions`, `one_time_codes`, `admin_account_links`, `student_profiles`, `deletion_requests`; RBAC bảng nối; `audit_logs`, `system_settings` |
| Catalog và Lesson | `khoa_on_luyen` → `mon_hoc` → `chu_de` (có cha) → `bai_giang`; `dang_ky_khoa_hoc` nối account-khóa, `tien_do_bai_giang` nối account-bài giảng. `la_mon_bat_buoc`/`isCompulsory` là phân loại, không phải cấp quyền hoặc yêu cầu đổi dữ liệu. |
| Question/Practice/Exam | Ngân hàng `ngan_hang_cau_hoi` và `cau_hoi`; `de_thi`, `khuon_mau_de`, `tieu_chi_ma_tran`, `cau_hoi_trong_de`; `bai_luyen_tap`, snapshot `bai_luyen_tap_cau_hoi`; `bai_lam`, `cau_tra_loi`, `so_cau_sai`, `lich_su_cham_lai`. Quy tắc G6 đọc `de_thi.quy_tac_cham_diem`, không dựa trên bảng phần thi lịch sử. |
| Progress/Adaptive | `hoat_dong_hoc_tap`, `ho_so_hoc_tap`, `muc_tieu_mon_hoc`, `tien_do_chu_de`, `lo_trinh_hoc_tap`, `chang_hoc_tap`, `nhiem_vu_hoc_tap` |
| CMS/AI | `cms_documents`; `phien_hoi_thoai`, `tin_nhan_ai`, `han_muc_ai_ngay`, `tai_lieu_tri_thuc`, `tai_lieu_tri_thuc_doan`; schema không chứng minh có tích hợp vector/LLM production |
| PRE/Thanh toán | `goi_pre`, `quyen_loi_cap`, `giao_dich`, `dang_ky_pre`, `payment_webhook_events`; event theo provider/event ID, khóa thanh toán và gia hạn theo account; demo tách khỏi cấp PRE thật |

Views: `de_thi_day_du`, `tai_khoan`, `tien_do_hoc_tap_tong_hop`, `vai_tro`, `vip_hien_hanh`. `accounts_touch_updated_at` gọi `touch_updated_at()`. Index quan trọng: unique email không phân biệt chữ hoa/thường, client reference theo tài khoản có predicate, snapshot theo attempt/question có predicate, GIN cho `cau_hoi.the` và tìm kiếm trigram theo định nghĩa SQL/catalog. Ngoài SQL, use cases còn cột nullable và quy ước audit; không suy diễn mọi thiết kế gốc đều được hiện thực.

## 11. Shared sau G7

Namespace mỗi lớp là `Scholyx\\Shared\\<thư mục>`; bảng dùng path dưới `backend/app/Shared`. Mỗi file có một class, không có enum/interface/trait hay function cấp file. Đã đọc toàn bộ 12 file, quét import/FQCN, lời gọi static, type hint, subclass, container/alias, route/middleware/config/bootstrap, jobs/events/commands, tests, Composer, scripts, frontend và tham chiếu string/dynamic trong phạm vi source. Không class Shared nào có explicit binding trong app đã boot; PDO là binding riêng, Guard đăng ký qua Auth, repository audit nhận PDO. Kiểm chứng từng FQCN bằng Reflection tới đúng file, Composer PSR-4 `App\\`/`Scholyx\\` → `app/`; không thêm alias/dynamic resolution. Không suy ra không có consumer bên ngoài dự án.

| File / class và phương thức public | Caller runtime chính | Caller/bằng chứng test | Đối chiếu Laravel, rủi ro và quyết định |
|---|---|---|---|
| `Audit/AuditLogRepository.php`: constructor PDO, `record` | Auth/Admin, Course, CMS, Billing, Grading, Profile, System, analytics job | DatabaseAccessTest (ghi danh + audit); kiểm tra Auth/RBAC/Compatibility | **C, giữ.** Log Laravel không phải audit append vào bảng cùng transaction; JSONB và nullable actor/target. |
| `Config/Env.php`: `get`, `appEnv`, `isProduction`, `isDevelopment`, `isDemoMode`, `frontendOrigin`, `corsAllowedOrigins`, `otpSecret`, `validateEnvironment` | Health API/web, RequestInput, AI, Invitation, Auth, webhook, Storage và Hash | Health/RequestCompatibility/ValidationApi/Compatibility gián tiếp | **B, giữ.** Laravel config là nguồn, adapter còn ép kiểu/fallback/diagnostics. `corsAllowedOrigins` không thấy caller nội bộ trực tiếp, nhưng class đang hoạt động; không bỏ public method khi chưa chứng minh lợi ích và tương đương. |
| `Database/DatabaseConnection.php`: `getInstance`, `checkHealth`, `toIso8601`, `parsePgTextArray`, `toPgTextArray`, `decodeJson`, `isUniqueViolation` | Repository/service đa module; health CLI/API/web, job, renderer bootstrap | DatabaseAccessTest, TransactionTest, TestCaseHelper và các fixtures tích hợp | **C, giữ.** Connection đã do Laravel cấp (G6), nhưng health shape, UTC, text[]/JSONB và SQLSTATE có consumer. |
| `Database/UnitOfWork.php`: `hashStringToInt`, `hashUuidToInt`, `acquireAdvisoryLock`, `withTransaction` | Admin/Auth, Practice/Exam/Attempt/Grading, Billing/webhook và các mutation service | TransactionTest, DatabaseAccessTest; domain suite | **C, giữ.** Laravel thay phần transaction chứ không thay quy ước key/advisory lock hoặc callback PDO. |
| `Exceptions/AppError.php`: constructor | Lớp con và renderer bootstrap | Request/Response/API qua Kernel | **C, giữ.** Status, code, details và JSON nghiệp vụ không đồng nhất HTTP exception mặc định. |
| `Exceptions/BadRequestException.php`: constructor | Validator, helper HTTP, các service | RequestSecurity/RequestCompatibility/ValidationApi | **C, giữ.** 400, details/code; ValidationException mặc định không cùng shape/status. |
| `Exceptions/ConflictException.php`: constructor | Auth, Admin/RBAC, Billing/webhook | Authentication, SecurityAndConcurrency, webhook contract | **C, giữ.** 409 và mã tùy nhánh nghiệp vụ. |
| `Exceptions/ForbiddenException.php`: constructor | Role/permission, Storage, Billing, Attempt/Exam/Practice | ScholyxGuardTest trực tiếp; RBAC/domain gián tiếp | **C, giữ.** 403 nghiệp vụ, không phải Laravel AuthorizationException tổng quát. |
| `Exceptions/NotFoundException.php`: constructor | Course, Lesson, CMS, các lượt làm và các service khác | HTTP contract và case tài nguyên không tồn tại | **C, giữ.** Phân biệt 404 nghiệp vụ với 404 route/method. |
| `Exceptions/UnauthorizedException.php`: constructor | Auth service, input/support và middleware có kiểm tra actor | Authentication/ScholyxGuard/response contract | **C, giữ.** Renderer đã dùng AuthenticationException cho Guard nhưng lớp này còn cho luồng domain. |
| `Security/Hash.php`: `sha256`, `hmacSha256`, `safeCompare`, `generateRandomToken`, `generateNumericOtp`, `hashPassword`, `verifyPassword`, `randomUnusablePasswordHash` | Guard/Auth, mời/reset quản trị, Storage, webhook | Auth/OTP/TestCaseHelper; cookie và webhook integration | **C, giữ.** Laravel Hash không thay SHA/HMAC/OTP, encoding token và fallback thuật toán mật khẩu. |
| `Validation/Guards.php`: `isGrade`, `isIsoDate`, `isEmail`, `normalizeIdentifier`, `optionalString`, `isPlainObject`, `isReason`, `isIntegerInRange`, `parsePagination` | Auth/Profile, Course/Question, Practice/Exam, Admin/CMS, Lesson/AI và các module validation | ValidationSemanticsTest và lỗi API/luồng nghiệp vụ | **C, giữ.** G5 chỉ chuyển luật tương đương; các luật này giữ coercion, tách list/map, `checkdate` và giới hạn. |

**Phân loại G7: A 0 / B 1 / C 11 / D 0 / E 0.** Không có class đủ điều kiện xóa, không sửa file PHP Shared, không thêm abstraction. Shared HTTP Request/Response và auth middleware legacy đã được loại trong các mốc trước, không phải công việc xóa mới của G7.

## 12. Lịch sử G1–G7

Các số liệu ở đây là checkpoint lịch sử, không cộng dồn hoặc thay thế G7:

| Giai đoạn | Quyết định đã nghiệm thu | Bằng chứng checkpoint |
|---|---|---|
| G1 | Request security, exception renderer không đọc lại body lỗi | `e5ebd23`; 7 ca / 83 assertions trọng tâm |
| G2 | Laravel/Symfony response, loại nửa response bridge, giữ cookie/CSV/tải/SSE | `14bfc36`; 53/787 toàn suite cuối G2, 8/180 trọng tâm |
| G3 | Laravel Request; bỏ bridge/request legacy; sửa precedence multipart text và byte-limit trước trim | `2cba194`; 60/904 toàn suite FinalFix, 7/117 trọng tâm |
| G4 | Guard `scholyx` theo request, không đổi phiên và RBAC | `d32d1f6`; 65/974, 5/70 Guard |
| G5 | Sáu nhóm luật Validator; đối chiếu OTP không đổi trước/sau | `4d6cb0b`; 134/1.282; ZIP G5 Final Verified |
| G6 | Nguồn PDO Laravel; DI Course/Question; ghi danh + audit dùng cùng phiên; kiểm toán write methods | `d00215c` ZIP; `c95f78b` audit bổ sung; 139/1.348; schema-only trùng |
| G7 | Kiểm kê rồi giữ Shared còn dùng, hợp nhất tài liệu; không thay runtime | Đạt kiểm chứng theo phạm vi mục 14; xem manifest bàn giao |

## 13. Cài đặt, chạy và vận hành cục bộ

1. Dùng Linux, PHP ≥8.4.1 với PDO PostgreSQL, mbstring, OpenSSL, XML/DOM, cURL và các extension Composer yêu cầu; Composer 2, PostgreSQL, Node 22 mới. Chỉ dùng DB phát triển **trống, riêng biệt**. Kiểm tra SQL có yêu cầu extension/quyền/role nào trước khi import; tuyệt đối không import vào DB thật hoặc chạy lại migration lịch sử.
2. Từ root: `psql -X -v ON_ERROR_STOP=1 -d <database-fixture-trống> -f database/scholyx_database.sql` chỉ khi cần dựng fixture mới. Không dùng Artisan migrate/rollback/reset để thay SQL chuẩn.
3. Sao chép `backend/.env.example` sang `backend/.env`; cấu hình `DB_CONNECTION=pgsql`, DB host/name/user/password theo môi trường, `APP_URL`, `FRONTEND_ORIGIN`, secrets riêng cho OTP/session và webhook nếu dùng. Không commit `.env`. Đồng nhất hostname dùng cho frontend/backend để không lỗi cookie. Nếu chuyển cổng frontend, đổi CORS origin theo cổng thực.
4. Trong `backend/`, tạo thư mục ghi được `bootstrap/cache`, `storage/framework/cache/data`, `storage/framework/sessions`, `storage/framework/views`, `storage/logs`. Chạy `composer install`, `composer check-platform-reqs`, `php artisan key:generate`, `php artisan scholyx:health`. Serve cục bộ: `php artisan serve --host=127.0.0.1 --port=4000`; API health `http://localhost:4000/api/health`.
5. Trong `frontend/`, `npm ci`, `npm run dev`, truy cập `http://localhost:3000`. Nếu API ở URL khác cấu hình `VITE_API_BASE_URL`. Build `npm run build`.
6. Test ghi **chỉ** trên DB fixture đã kiểm tra bằng `current_database()` và cấu hình Laravel. `DatabaseAccessTest` yêu cầu tên `scholyx_test_*` hoặc `scholyx_option1_*`, socket `/var/run/postgresql`, không `DB_URL`/`DATABASE_URL`. Trong `backend/` dùng `vendor/bin/phpunit` hoặc `composer test`; trong frontend dùng `npm run lint`, `npm run test:registry`, `npm run test:content`, `npm run test:review`. Probe SAPI `tests/request-finalfix-http.php` cần PHP CLI cURL, loopback :3000, `SCHOLYX_FINALFIX_ISOLATED=yes`, URL DB rỗng, `FILESYSTEM_DISK=local` và kiểm tra DB như trong script.

Scripts Windows: `check-environment.ps1`, `setup-xampp.ps1`, `setup-laragon.ps1`, `start-project.ps1`, `stop-project.ps1`, `test-project.ps1` trong `scripts/windows/`. Đọc script trước khi chạy, dùng terminal đúng thư mục và DB cô lập; cảnh báo version tối thiểu in bởi script cũ không thay Composer platform requirement. Apache document root hoặc alias phải trỏ `backend/public`, không trỏ thư mục chứa `.env`. `scripts/package-release.sh` là helper đóng gói; ZIP G7 được xuất riêng từ tracked source và kiểm manifest. Không có production URL của mốc này.

## 14. Kết quả kiểm thử G7

| Hạng mục | Lệnh hoặc bằng chứng | Kết quả thực tế |
|---|---|---|
| PHP syntax | `git ls-files -z '*.php'` → `php -l` từng file | 164 file, 0 lỗi |
| Composer / Shared class resolution | `validate --strict`, `check-platform-reqs`, `dump-autoload -o --strict-psr --strict-ambiguous`; reflection trên app đã boot | PASS; 12 FQCN đúng file, không explicit binding Shared; không đổi autoload config |
| Backend lần G7 | `vendor/bin/phpunit --log-junit …` trên PostgreSQL fixture | 139 ca / 1.348 assertions, 0 failures/errors/skipped/incomplete; khoảng 20,1 giây |
| API / Auth / Security | Kernel suites và so sánh PHP SAPI giữa G6 giải nén và G7; `route:list --path=api --json`, `scholyx:health` | 117 mục trùng byte; 14 JSON exchange trùng status/headers/body sau khi bỏ Date/Host và chỉ chuẩn hóa `serverNow` (Attempt/Exam), `serverTimeIso` (countdown). Login/me/403/logout/revoke đạt và SSE 17 frame đến EOF ở cả hai. Suite gồm CSRF/CORS, security headers, OTP, mật khẩu, RBAC, multipart/byte-limit, CSV và signed download. |
| Multipart và giới hạn SAPI | `php tests/request-finalfix-http.php` với PHP SAPI trên loopback | Multipart text HTTP 201, chỉ file 400; JSON và whitespace tại 249.999 / 250.000 / 250.001 byte cho 200 / 200 / 400. |
| PostgreSQL/Shared | `DatabaseAccessTest`, `TransactionTest` trong full suite; `pg_dump --schema-only` rồi `cmp` với G6 | PASS identity, lock/scope/cùng phiên, health failure, nested savepoint và rollback; schema dump trùng byte khi chỉ loại token ngẫu nhiên `\\restrict`/`\\unrestrict` |
| Frontend | `npm --prefix frontend run lint`, `build`, `test:registry`, `test:content`, `test:review` | PASS; 26 test (20+3+3), 0 fail; Vite cảnh báo kích thước chunk, không sửa frontend |

Schema được kiểm chứng sau test trên fixture `scholyx_option1_1796374633` qua Unix socket, xác nhận `current_database()` và không dùng URL DB. Tái kiểm chứng bằng `pg_dump --schema-only` trước/sau, bỏ đúng dòng `\\restrict`/`\\unrestrict` ngẫu nhiên, `cmp` và SHA-256. Dump chuẩn hóa trùng `d36682876ed7ea52a1a3b80dcbb930c923eade12d8232e90d1fe2ae2c65a0467` (gồm object ACL/default ACL trong dump; không suy rộng tới quyền cấp cluster). Không snapshot dữ liệu hàng, không migration hoặc ghi production.

## 15. Hợp nhất, giới hạn và bàn giao

| Tài liệu rà soát | Quyết định và nội dung đã chuyển |
|---|---|
| `README.md` | Giữ làm trang giới thiệu/dẫn tới tài liệu này. |
| `ARCHITECTURE.md`, `backend/README.md` | Bỏ bản lặp và link kiến trúc không tồn tại; thay bằng cấu trúc/module/kiến trúc hiện tại, không lặp khẳng định chuyển toàn bộ sang Laravel hoặc “G6 chưa bắt đầu”. |
| `BAN-GIAO.md` | Bỏ báo cáo frontend trung gian; giữ quan hệ branding và phân loại môn. Lịch sử bỏ breadcrumb, giao diện sáng mặc định và không chọn sẵn Toán không phải thay đổi G7; không tiến hành migration thay cờ môn. |
| `BAO-CAO-CHUAN-HOA-LARAVEL.md`, `docs/LARAVEL_STANDARDIZATION_PROGRESS.md` | Hợp nhất Shared, cấu trúc, tiến độ G1–G6 và bằng chứng kiểm chứng. Không coi ma trận từng lượt là hướng dẫn hiện hành; lịch sử đầy đủ còn tại Git G6 và ZIP không chỉnh sửa. |
| `database/DATABASE.md` | Bỏ báo cáo schema từ một bản cũ (53 bảng, mô tả `de_thi_phan`/bảng thanh toán cũ); thay bằng SQL và catalog đã đo, giữ hướng dẫn chỉ dùng fixture. |
| `docs/G6_DATABASE_INVENTORY.md`, `docs/G6_DATABASE_VERIFICATION.md`, `docs/G6_WRITE_REPOSITORY_FINAL_AUDIT.md` | Hợp nhất lựa chọn PDO, bằng chứng giao dịch/lock/schema và checksum. Ma trận từng phương thức và baseline schema-only lịch sử còn ở commit `d00215c`/`c95f78b` và hai artifact G6 đã giao; không làm mất bằng chứng. |
| `scripts/README.md` | Hợp nhất danh sách script và giới hạn Windows vào mục 13. |
| `frontend/README.md` | File trống từ baseline, giữ nguyên để toàn bộ frontend không đổi; không phải tài liệu kỹ thuật thứ hai. |
| 9 PDF/DOCX trong `Tai-Lieu-thiet-ke-he-thong/` | Giữ nguyên bản: sơ đồ trình tự/hoạt động, sơ đồ DB/từ điển dữ liệu, công nghệ hệ thống, hai tài liệu class diagram, SRS và use case. Là nguồn yêu cầu/thiết kế lịch sử; schema, lớp và kiến trúc hiện hành phải tra source. |

Diff với ZIP G6: **298 → 290 file source**; thêm 1 tài liệu, sửa README, bỏ 9 tài liệu trung gian có trong ZIP, 288 file trùng byte. So với workspace trước G7, bỏ thêm báo cáo audit bổ sung (tổng 10 tài liệu xóa); bằng chứng vẫn ở Git/artifact. Tài liệu tracked từ ZIP G6: 11 Markdown + 9 PDF/DOCX → 3 Markdown (gồm frontend README rỗng) + 9 PDF/DOCX. Giữ 164 file PHP và 12/12 lớp Shared; không có lớp cần review để xóa. Không phát hiện file rác tracked cần xóa; sản phẩm build/test không đóng gói.

Baseline chính: ZIP `Scholyx_Laravel_G6_Database_Completed.zip` tại `d00215c`, 298 tệp (164 PHP, 12 tệp/lớp Shared), SHA-256 `9fe83a2a9fd57aced81f8a9187df369350cd3d7332f2321935f4993c929a15da`. Vòng audit bổ sung chỉ thêm/sửa tài liệu tại `c95f78b`. ZIP G5 chỉ dùng để đối chiếu nguồn, không ghép mã. Manifest đi kèm ghi path, size, SHA-256, type và trạng thái. Tệp sinh tự động/log/cache/build/dependencies không thuộc source bàn giao. Không còn điều kiện bắt buộc chưa kiểm chứng trong phạm vi fixture; chưa kiểm chứng UI thực tế trên trình duyệt, Windows/XAMPP/Laragon, proxy/CDN production và SSE buffering qua proxy, callback gốc nhà cung cấp, thanh toán thật, mail, broker hoặc Storage S3/R2 thật; provider AI trực tiếp không được xác nhận. Không đổi API, nghiệp vụ, database, security, frontend, migrations hay dependency; không triển khai và dừng tại G7.
