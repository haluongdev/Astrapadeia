# Scholyx — Hệ thống học tập và ôn luyện THPT

Scholyx là nền tảng học tập và ôn thi dành cho học sinh trung học phổ thông. Hệ thống cung cấp danh mục khóa học, môn học và chủ đề; bài giảng; ngân hàng câu hỏi; luyện tập; thi thử; chấm điểm; theo dõi tiến độ; học tập cá nhân hóa; trợ lý AI; cùng các công cụ quản trị nội dung, tài khoản và gói PRE.

Tên **Astrapeidia V2** xuất hiện trong frontend/branding. Tên kỹ thuật của dự án, backend, cơ sở dữ liệu và cấu hình vẫn là **Scholyx**.

Tài liệu này mô tả hệ thống theo implementation hiện có trong source code. Đây là tài liệu tham chiếu cho người phát triển, triển khai và vận hành; không phải nhật ký nâng cấp hay báo cáo tiến độ.

---

## Mục lục

- [1. Phạm vi và đối tượng sử dụng](#1-phạm-vi-và-đối-tượng-sử-dụng)
- [2. Năng lực chức năng](#2-năng-lực-chức-năng)
- [3. Kiến trúc tổng thể](#3-kiến-trúc-tổng-thể)
- [4. Công nghệ và yêu cầu môi trường](#4-công-nghệ-và-yêu-cầu-môi-trường)
- [5. Cấu trúc thư mục](#5-cấu-trúc-thư-mục)
- [6. Backend và các module nghiệp vụ](#6-backend-và-các-module-nghiệp-vụ)
- [7. Frontend](#7-frontend)
- [8. API](#8-api)
- [9. Xác thực, phiên và phân quyền](#9-xác-thực-phiên-và-phân-quyền)
- [10. Quy tắc bảo mật và xử lý dữ liệu đầu vào](#10-quy-tắc-bảo-mật-và-xử-lý-dữ-liệu-đầu-vào)
- [11. Cơ sở dữ liệu](#11-cơ-sở-dữ-liệu)
- [12. Lưu trữ tệp, AI, thanh toán và realtime](#12-lưu-trữ-tệp-ai-thanh-toán-và-realtime)
- [13. Cấu hình môi trường](#13-cấu-hình-môi-trường)
- [14. Cài đặt và chạy local](#14-cài-đặt-và-chạy-local)
- [15. Kiểm thử và kiểm tra sức khỏe](#15-kiểm-thử-và-kiểm-tra-sức-khỏe)
- [16. Triển khai và vận hành](#16-triển-khai-và-vận-hành)
- [17. Giới hạn và các tích hợp cần cấu hình thực tế](#17-giới-hạn-và-các-tích-hợp-cần-cấu-hình-thực-tế)
- [18. Tài liệu và nguồn kỹ thuật](#18-tài-liệu-và-nguồn-kỹ-thuật)

---

## 1. Phạm vi và đối tượng sử dụng

Scholyx phục vụ các nhóm người dùng chính:

| Nhóm                          | Phạm vi sử dụng                                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Khách                         | Truy cập các nội dung công khai, danh mục và các luồng đăng ký/đăng nhập được cho phép                              |
| Học sinh                      | Quản lý hồ sơ, học bài, luyện tập, thi thử, xem kết quả, theo dõi tiến độ và sử dụng các tính năng học tập được cấp |
| Quản trị nội dung / giáo viên | Quản lý nội dung theo quyền, xử lý các nghiệp vụ CMS và chấm bài được phân quyền                                    |
| Quản trị hệ thống             | Quản lý tài khoản, vai trò/quyền, cấu hình hệ thống, audit, yêu cầu xóa dữ liệu và các nghiệp vụ quản trị PRE       |

Quyền thực tế được xác định bởi session, role và permission trong backend. Tên nhóm người dùng trong bảng chỉ mô tả mục đích sử dụng, không thay thế kiểm tra quyền ở từng API.

## 2. Năng lực chức năng

### 2.1. Học tập và nội dung

- Duyệt danh mục khóa ôn luyện, môn học và chủ đề.
- Xem danh sách và nội dung bài giảng.
- Theo dõi tiến độ bài học, tiếp tục học và quản lý nội dung cá nhân như yêu thích/ghi chú ở các luồng được hỗ trợ.
- Truy cập nội dung theo trạng thái xuất bản và tier/quyền hiện hành.
- Quản lý nội dung qua CMS và đồng bộ các loại tài liệu với bảng domain tương ứng.

### 2.2. Câu hỏi, luyện tập và thi thử

- Tra cứu ngân hàng câu hỏi với bộ lọc và điều kiện công khai.
- Tạo phiên luyện tập, chọn câu hỏi, lưu câu trả lời, lưu nháp và khôi phục phiên.
- Nộp bài luyện tập và theo dõi sổ câu hỏi sai.
- Xem danh mục đề thi, bắt đầu hoặc khôi phục lượt thi, nộp bài và xem kết quả.
- Xem thống kê và bảng xếp hạng của đề thi khi endpoint và quyền cho phép.
- Quản lý lượt làm, thời hạn làm bài, lịch sử chấm và thao tác chấm lại có quyền.

### 2.3. Tiến độ và học tập cá nhân hóa

- Dashboard tiến độ và hoạt động học tập.
- Thống kê theo dòng thời gian và nhóm năng lực/nhận thức.
- Mục tiêu môn học, lộ trình học tập, nhiệm vụ và trạng thái nhiệm vụ.
- Countdown và nội dung ôn tập tổng hợp.
- Dữ liệu tiến độ được gắn với tài khoản học sinh.

### 2.4. Tài khoản và quản trị

- Đăng ký, kích hoạt tài khoản bằng OTP, đăng nhập, đăng xuất và khôi phục mật khẩu.
- Quản lý hồ sơ và yêu cầu xóa dữ liệu.
- Quản lý tài khoản nội bộ, lời mời, vai trò và quyền.
- Quản lý cấu hình, audit log, yêu cầu xóa dữ liệu và nghiệp vụ PRE.
- Các thao tác quản trị được bảo vệ bởi role/permission tương ứng.

### 2.5. Trợ lý AI và PRE

- Chat AI, lịch sử hội thoại, quota và phản hồi.
- Có nhánh xử lý ngữ cảnh/guardrail và cấu hình provider AI.
- Quản lý gói PRE, giao dịch và luồng webhook thanh toán.
- Chế độ thanh toán mô phỏng phục vụ môi trường demo; không đồng nghĩa giao dịch thu tiền thật.

## 3. Kiến trúc tổng thể

Scholyx sử dụng mô hình **React SPA → JSON API Laravel → service nghiệp vụ → repository → PostgreSQL**.

```text
┌──────────────────────────────────────────────────────────┐
│                    Người dùng / Browser                  │
└────────────────────────────┬─────────────────────────────┘
                             │
                             ▼
┌──────────────────────────────────────────────────────────┐
│             Frontend React + TypeScript + Vite            │
│  Routes / Screens / Context / Components / API Services   │
└────────────────────────────┬─────────────────────────────┘
                             │ HTTP / JSON / Cookie
                             ▼
┌──────────────────────────────────────────────────────────┐
│                    Laravel 13 Backend                     │
│  Routes → Middleware → API Controllers → Module Services │
│                                      │                    │
│                                      ▼                    │
│                                  Repositories             │
└────────────────────────────┬─────────────────────────────┘
                             │ PDO / SQL
                             ▼
┌──────────────────────────────────────────────────────────┐
│                       PostgreSQL                          │
│  Tài khoản / RBAC / Nội dung / Bài làm / Tiến độ / PRE    │
└──────────────────────────────────────────────────────────┘
```

### 3.1. Frontend

Frontend là ứng dụng React chạy trong trình duyệt. Vite phục vụ môi trường phát triển và tạo bundle production. Frontend gọi backend qua các service API trong `frontend/src/services/`. Địa chỉ API được cấu hình bằng `VITE_API_BASE_URL`.

### 3.2. Backend

Backend là ứng dụng Laravel 13, cung cấp API dưới prefix `/api`. Route gọi API controller; controller điều phối service của module; service thực thi quy tắc nghiệp vụ và repository thao tác dữ liệu.

Laravel quản lý vòng đời ứng dụng, middleware, container, cấu hình, logging, filesystem, queue và transaction. PDO PostgreSQL được cấp qua Laravel Database Manager. Các repository sử dụng SQL/PDO trực tiếp ở những nơi cần giữ chính xác semantics PostgreSQL và hợp đồng dữ liệu hiện hành.

### 3.3. Giao tiếp và response

- API chính sử dụng HTTP JSON.
- Các response JSON thành công được chuẩn hóa theo hợp đồng tương thích của frontend.
- Lỗi API có cấu trúc `error`, `code` và có thể có `details`.
- `X-Request-Id` được sử dụng để tương quan request và lỗi.
- CSV, file download và Server-Sent Events (SSE) sử dụng response chuyên dụng, không bị ép qua JSON response helper.
- SSE truyền dữ liệu hội thoại theo luồng HTTP; các chức năng chính không phụ thuộc WebSocket.

### 3.4. Luồng xử lý request

1. Request đi vào Laravel qua `backend/public/index.php`.
2. Middleware chuẩn hóa đường dẫn, áp dụng CORS/CSRF/security policy và tạo/duy trì request ID.
3. Laravel route chuyển request tới API controller.
4. Middleware xác thực và kiểm tra role/permission nếu endpoint yêu cầu.
5. Controller gọi service nghiệp vụ.
6. Service phối hợp repository và các module liên quan.
7. Repository đọc/ghi PostgreSQL qua PDO do Laravel cấp.
8. Response được trả về theo loại nội dung của endpoint: JSON, CSV, binary download hoặc SSE.

## 4. Công nghệ và yêu cầu môi trường

| Thành phần           | Công nghệ / yêu cầu                                                                                                                                               |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend runtime      | PHP theo Composer constraint `^8.3`; cần đáp ứng platform requirement thực tế của toàn bộ dependency trong `composer.lock`                                        |
| Backend framework    | Laravel `^13.17`                                                                                                                                                  |
| PHP extensions       | Tối thiểu các extension được khai báo: PDO, PDO PostgreSQL, JSON, mbstring; các package/runtime có thể yêu cầu thêm OpenSSL, cURL, XML/DOM và extension tương ứng |
| Database             | PostgreSQL; backend dùng driver `pgsql`, PDO, JSONB và các tính năng PostgreSQL                                                                                   |
| Backend dependencies | Composer                                                                                                                                                          |
| Frontend runtime     | Node.js và npm; dùng phiên bản Node tương thích với engine của Vite và lockfile                                                                                   |
| Frontend             | React 19, TypeScript, Vite 8, Tailwind CSS 4                                                                                                                      |
| Test backend         | PHPUnit                                                                                                                                                           |
| Test frontend        | TypeScript check và các test Node/tsx theo scripts trong `frontend/package.json`                                                                                  |

**Lưu ý phiên bản:** `composer.json` và `package.json` thể hiện version range; lockfiles mới là căn cứ để cài đúng dependency đã khóa. Không tự ý bỏ lockfile hoặc dùng `--ignore-platform-reqs` để vượt qua lỗi môi trường. Khi triển khai, hãy chạy `composer check-platform-reqs` và dùng `npm ci`.

## 5. Cấu trúc thư mục

```text
Scholyx/
├── backend/
│   ├── app/
│   │   ├── Auth/                 # Guard và principal xác thực
│   │   ├── Http/                 # Middleware, API controllers, HTTP support
│   │   ├── Models/               # Một số Eloquent models
│   │   ├── Modules/              # Các module nghiệp vụ
│   │   ├── Providers/            # Service provider và binding
│   │   ├── Services/             # Dịch vụ dùng chung, gồm Storage
│   │   └── Shared/               # Thành phần dùng chung còn được sử dụng
│   ├── bootstrap/                # Bootstrap Laravel
│   ├── config/                   # Cấu hình Laravel và Scholyx
│   ├── database/                 # Migration Laravel
│   ├── public/                   # Web document root
│   ├── routes/                   # API, web, console, channels
│   ├── storage/                  # Log/cache/session/view runtime
│   ├── tests/                    # Unit/Feature/Integration/API contract
│   ├── artisan
│   ├── composer.json
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── data/
│   │   ├── routes/
│   │   ├── services/             # API clients theo miền chức năng
│   │   ├── types/
│   │   └── utils/
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
├── database/
│   ├── scholyx_database.sql      # SQL chuẩn để dựng database
│   ├── migrations/               # Script SQL lịch sử/theo giai đoạn
│   └── seeds/                    # Script seed lịch sử
├── docs/
│   └── SCHOLYX_SYSTEM_DOCUMENTATION.md
├── scripts/
│   └── windows/                  # Script hỗ trợ Windows
├── tests/                        # Các kiểm tra/tiện ích ở cấp repository
└── Tai-Lieu-thiet-ke-he-thong/   # Tài liệu yêu cầu/thiết kế tham khảo
```

`backend/public/` là document root của backend. Không cấu hình web server trỏ trực tiếp vào thư mục `backend/` hoặc thư mục chứa `.env`.

## 6. Backend và các module nghiệp vụ

Các module được tổ chức theo luồng **Controller → Service → Repository**. Tên class cụ thể nằm trong `backend/app/Modules/<Module>/`.

| Module               | Trách nhiệm chính                                                            |
| -------------------- | ---------------------------------------------------------------------------- |
| Auth                 | Đăng ký, OTP, đăng nhập, phiên, đăng xuất, khôi phục mật khẩu                |
| Admin                | Quản lý tài khoản, lời mời, liên kết tài khoản và RBAC                       |
| Profile              | Hồ sơ, dữ liệu cá nhân, yêu cầu xóa và export                                |
| Course               | Danh mục khóa học, môn học, chủ đề và ghi danh                               |
| Lesson               | Nội dung bài giảng, truy cập theo tier, tiến độ và dữ liệu cá nhân liên quan |
| Question             | Tra cứu ngân hàng câu hỏi và lọc nội dung được công khai                     |
| Practice             | Phiên luyện tập, câu trả lời, lưu/khôi phục/nộp bài và sổ câu sai            |
| Exam                 | Danh mục đề, bắt đầu/khôi phục lượt thi, kết quả, thống kê và bảng xếp hạng  |
| Attempt              | Quản lý lượt làm, quyền sở hữu, câu trả lời, deadline và nộp bài             |
| Grading              | Hàng đợi chấm, lịch sử chấm và chấm lại                                      |
| Progress             | Dashboard, hoạt động và mastery                                              |
| Analytics            | Timeline và phân tích tiến độ học tập                                        |
| PersonalizedLearning | Mục tiêu, countdown, review, lộ trình và nhiệm vụ học tập                    |
| Billing              | Gói PRE, giao dịch, quản trị giao dịch và tiếp nhận webhook thanh toán       |
| Cms                  | Quản lý tài liệu CMS, đồng bộ dữ liệu domain, archive và audit               |
| AI                   | Trạng thái AI, hội thoại, stream, quota, lịch sử và phản hồi                 |
| System               | Cấu hình hệ thống, audit và xử lý yêu cầu dữ liệu                            |

Ngoài các module trên:

- `backend/app/Http/Controllers/Api/` chứa lớp API controller ở biên HTTP, định tuyến request tới module tương ứng.
- `backend/app/Auth/` triển khai Guard và đối tượng người dùng đã xác thực.
- `backend/app/Http/Middleware/` chứa middleware chuẩn hóa path, bảo mật/CORS, role và permission.
- `backend/app/Shared/` chứa các tiện ích dùng chung như database connection helper, transaction/unit of work, hash, validation guards và audit repository.
- `backend/app/Jobs/ProcessAttemptAnalyticsJob.php` xử lý ghi nhận analytics cho lượt làm.
- `backend/app/Events/ScholyxRealtimeEvent.php` và `routes/channels.php` là phần wiring event/channel của Laravel.

Các Eloquent model hiện có gồm Account, Subject, Exam và VipPlan. Việc có model không có nghĩa mọi repository đều dùng Eloquent; nhiều thao tác dữ liệu vẫn được thực hiện qua repository PDO/SQL.

## 7. Frontend

Frontend nằm trong `frontend/` và được khởi chạy bằng Vite.

Các vùng mã nguồn chính:

| Thư mục           | Vai trò                                                                   |
| ----------------- | ------------------------------------------------------------------------- |
| `src/components/` | Thành phần giao diện tái sử dụng                                          |
| `src/routes/`     | Điều phối màn hình/route và registry màn hình                             |
| `src/context/`    | Context và trạng thái dùng chung                                          |
| `src/services/`   | Client gọi API, chia theo miền Auth, Admin, AI, CMS, học tập, PRE và HTTP |
| `src/types/`      | Kiểu dữ liệu TypeScript                                                   |
| `src/utils/`      | Hàm tiện ích và logic dùng chung                                          |
| `src/config/`     | Cấu hình frontend                                                         |
| `src/data/`       | Dữ liệu tĩnh/khởi tạo được sử dụng bởi giao diện                          |

Frontend khởi tạo React tại `src/main.tsx`, render `App.tsx` và import stylesheet gốc. Cấu hình địa chỉ backend:

```env
VITE_API_BASE_URL=http://localhost:4000
```

Nếu backend chạy ở host/cổng khác, cập nhật biến trên trong môi trường frontend và đồng thời cấu hình CORS ở backend để cho phép đúng origin frontend.

Các lệnh frontend được khai báo trong `frontend/package.json`:

```bash
npm run dev
npm run build
npm run preview
npm run lint
npm run test:registry
npm run test:content
npm run test:review
```

`npm run lint` thực hiện TypeScript check (`tsc --noEmit`); các lệnh test chạy những bộ test frontend tương ứng. `npm run build` tạo bundle production trong thư mục build của Vite.

## 8. API

### 8.1. Quy ước chung

- Base path: `/api`.
- API sử dụng JSON cho request/response thông thường.
- Các route đọc dữ liệu thường dùng `GET`; thao tác tạo dùng `POST`; cập nhật dùng `PATCH`/`PUT`; xóa dùng `DELETE`, theo khai báo cụ thể trong `backend/routes/api.php`.
- Endpoint có yêu cầu đăng nhập sử dụng middleware `auth:scholyx`.
- Các endpoint quản trị/nghiệp vụ hạn chế tiếp tục kiểm tra role hoặc permission.
- Lỗi nghiệp vụ trả HTTP status phù hợp và payload có `error`, `code`; `details` có thể xuất hiện khi cần.
- Route hoặc HTTP method không tồn tại được ánh xạ về response lỗi JSON theo quy ước backend.

### 8.2. Các nhóm endpoint

| Prefix / endpoint              | Chức năng                                                                                |
| ------------------------------ | ---------------------------------------------------------------------------------------- |
| `GET /api/health`              | Health check của ứng dụng                                                                |
| `/api/auth/*`                  | Đăng ký, OTP, kích hoạt, đăng nhập, đăng xuất, thông tin tài khoản và khôi phục mật khẩu |
| `/api/profile/*`               | Hồ sơ, cập nhật, yêu cầu xóa và export dữ liệu                                           |
| `/api/admin/*`                 | Tài khoản, lời mời, RBAC, audit, cấu hình, yêu cầu xóa và quản trị PRE                   |
| `/api/cms/*`                   | Quản trị nội dung CMS                                                                    |
| `/api/ai/*`                    | Trạng thái AI, chat stream, quota, lịch sử và phản hồi                                   |
| `/api/courses/*`               | Danh mục khóa học, môn học, chủ đề và ghi danh                                           |
| `/api/lessons/*`               | Danh sách/chi tiết bài giảng và tiến độ                                                  |
| `GET /api/questions`           | Tra cứu câu hỏi                                                                          |
| `/api/practice/*`              | Phiên luyện tập, quota, đáp án, nộp bài và câu hỏi sai                                   |
| `/api/exams/*`                 | Đề thi, lượt thi, kết quả, thống kê và bảng xếp hạng                                     |
| `/api/attempts/*`              | Lượt làm và câu trả lời                                                                  |
| `/api/grading/*`               | Hàng đợi chấm, lịch sử và chấm lại                                                       |
| `/api/progress/*`              | Dashboard và hoạt động học tập                                                           |
| `GET /api/analytics`           | Phân tích học tập                                                                        |
| `/api/personalized-learning/*` | Countdown, lộ trình, nhiệm vụ và ôn tập tổng hợp                                         |
| `/api/storage/*`               | Upload, signed URL và download                                                           |
| `/api/payments/*`              | Luồng webhook/thanh toán theo route hiện hành                                            |

Đây là bản đồ API theo miền chức năng, không phải danh sách đầy đủ từng route. HTTP verb, tham số, middleware và payload chính xác phải được tra trực tiếp trong `backend/routes/api.php`, controller và service tương ứng. Không suy diễn endpoint chỉ từ tên prefix.

### 8.3. Health check

- Laravel health endpoint: `/up`.
- Scholyx API health endpoint: `/api/health`.
- Artisan health command: `php artisan scholyx:health`.

## 9. Xác thực, phiên và phân quyền

### 9.1. Authentication và session

Scholyx sử dụng Laravel custom guard tên `scholyx`, được đăng ký trong `AppServiceProvider` và triển khai bởi `ScholyxGuard`.

Phiên đăng nhập dựa trên cookie `sx_session` chứa opaque token:

- Token thô được gửi qua cookie, không đưa vào JSON response.
- Cơ sở dữ liệu lưu giá trị băm SHA-256 để tra cứu session.
- Cookie được cấu hình HttpOnly, path `/`, SameSite=Lax; thuộc tính Secure phụ thuộc môi trường production.
- Thời hạn mặc định của phiên là 12 giờ; idle timeout mặc định là 30 phút.
- Tài khoản phải active; session không bị revoke và chưa hết hạn/idle mới được chấp nhận.
- Logout revoke session và trả cookie hết hạn.
- Guard lưu kết quả xác thực trong request hiện tại và chỉ touch `last_seen_at` một lần khi session hợp lệ.

Các biến môi trường session/secret cần được cấu hình riêng cho từng môi trường. Không chia sẻ cookie secret, session secret hoặc token giữa các môi trường.

### 9.2. OTP và mật khẩu

- OTP có thời hạn, giới hạn số lần thử và phân tách theo purpose.
- OTP được lưu dưới dạng hash/HMAC thay vì lưu mã thô.
- Mã OTP dạng chuỗi sáu chữ số; phải giữ được số 0 ở đầu.
- Mật khẩu được hash bằng Argon2id khi khả dụng hoặc bcrypt theo cấu hình/fallback của implementation.
- Không ghi OTP, password, session token hoặc secret vào log.

### 9.3. RBAC

RBAC sử dụng các quan hệ `accounts`, `account_roles`, `roles`, `role_permissions` và `permissions`.

Alias role tương thích gồm:

| Alias       | Role      |
| ----------- | --------- |
| `admin`     | `qtv`     |
| `giao_vien` | `qtnd`    |
| `hoc_sinh`  | `student` |

Middleware `scholyx.role` và `scholyx.permission` bảo vệ route theo role/permission. Gate có cơ chế override cho `qtv`, nhưng không thay thế các kiểm tra quyền nghiệp vụ tường minh trong service hoặc repository.

## 10. Quy tắc bảo mật và xử lý dữ liệu đầu vào

Các lớp bảo vệ được triển khai tại middleware, validation, guard, service và database:

- **CORS:** sử dụng origin allowlist cấu hình; hỗ trợ preflight OPTIONS và credentials theo policy.
- **CSRF:** kiểm tra ngữ cảnh trình duyệt dựa trên Origin/Sec-Fetch-Site theo policy; webhook có luồng xác thực chữ ký riêng.
- **Security headers:** được áp dụng cho response thành công và lỗi.
- **Request ID:** response có `X-Request-Id` để truy vết.
- **Input validation:** các quy tắc định dạng được thực hiện qua Laravel Validator và các guard tương thích nghiệp vụ.
- **Body size:** giới hạn raw body 250.000 byte được kiểm tra trước bước trim.
- **SQL:** repository sử dụng bind parameter; transaction và lock được điều phối trên cùng PDO connection khi cần.
- **Webhook:** kiểm tra chữ ký, số tiền, trạng thái và event replay trước khi xử lý giao dịch.
- **Storage:** kiểm tra quyền và sử dụng URL ký cho download.
- **Secrets:** cấu hình qua environment; không commit `.env` hoặc đưa secret vào mã nguồn.

Một số semantics đầu vào được giữ theo hợp đồng hiện hữu (ví dụ UUID, OTP, grade, ngày và pagination). Khi thay đổi validation, cần kiểm tra tương thích request cũ và test API contract; không thay máy móc bằng rule Laravel mặc định nếu hành vi khác.

PHP SAPI có thể không cung cấp raw multipart body theo cùng cách với JSON. Vì vậy cần cấu hình `post_max_size`/upload limits phù hợp ở PHP và kiểm thử multipart qua web server thực tế, không chỉ qua unit test.

## 11. Cơ sở dữ liệu

### 11.1. Hệ quản trị và nguồn schema

- Hệ quản trị: PostgreSQL.
- Schema chuẩn để dựng database mới: `database/scholyx_database.sql`.
- Schema ứng dụng sử dụng schema PostgreSQL `public`.
- Backend kết nối qua Laravel connection `pgsql`, PDO.
- Database có sử dụng các kiểu/tính năng PostgreSQL như JSONB, array, CTE, window functions, `RETURNING`, `ON CONFLICT`, partial index và advisory transaction lock.

`database/scholyx_database.sql` là nguồn dựng schema chuẩn của repository. Các file trong `database/migrations/` và `database/seeds/` là script theo giai đoạn/lịch sử; không tự động chạy toàn bộ các file đó lên một database đã có schema chuẩn.

### 11.2. Các miền dữ liệu chính

| Miền                         | Các bảng/quan hệ tiêu biểu                                                                                                                               |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tài khoản và quản trị        | `accounts`, `sessions`, `one_time_codes`, `admin_account_links`, `student_profiles`, `deletion_requests`, các bảng RBAC, `audit_logs`, `system_settings` |
| Khóa học và bài giảng        | `khoa_on_luyen`, `mon_hoc`, `chu_de`, `bai_giang`, `dang_ky_khoa_hoc`, `tien_do_bai_giang`                                                               |
| Câu hỏi và đề thi            | `ngan_hang_cau_hoi`, `cau_hoi`, `de_thi`, `khuon_mau_de`, `tieu_chi_ma_tran`, `cau_hoi_trong_de`                                                         |
| Luyện tập và lượt làm        | `bai_luyen_tap`, `bai_luyen_tap_cau_hoi`, `bai_lam`, `cau_tra_loi`, `so_cau_sai`, `lich_su_cham_lai`                                                     |
| Tiến độ và học tập thích ứng | `hoat_dong_hoc_tap`, `ho_so_hoc_tap`, `muc_tieu_mon_hoc`, `tien_do_chu_de`, `lo_trinh_hoc_tap`, `chang_hoc_tap`, `nhiem_vu_hoc_tap`                      |
| CMS và AI                    | `cms_documents`, `phien_hoi_thoai`, `tin_nhan_ai`, `han_muc_ai_ngay`, `tai_lieu_tri_thuc`, `tai_lieu_tri_thuc_doan`                                      |
| PRE và thanh toán            | `goi_pre`, `quyen_loi_cap`, `giao_dich`, `dang_ky_pre`, `payment_webhook_events`                                                                         |

Một số view có trong schema gồm `de_thi_day_du`, `tai_khoan`, `tien_do_hoc_tap_tong_hop`, `vai_tro` và `vip_hien_hanh`. Chi tiết cột, constraint, index, trigger và view phải được tra trong SQL chuẩn.

### 11.3. Repository, transaction và concurrency

- Laravel Database Manager quản lý kết nối PostgreSQL.
- `PDO::class` được bind từ connection `pgsql` của Laravel.
- Repository sử dụng PDO/SQL khi cần kiểm soát bind, NULL, row count, timestamp, JSONB/array, `RETURNING`, `ON CONFLICT`, SQLSTATE và locking.
- `UnitOfWork` điều phối transaction/savepoint theo Laravel transaction API và truyền cùng PDO connection vào callback.
- Advisory lock được sử dụng cho một số luồng cần đồng bộ hóa thao tác đồng thời.
- Các thao tác ghi liên quan nhiều bảng, chẳng hạn ghi danh và audit, được đặt trong cùng transaction khi implementation yêu cầu.

Không tự ý đổi repository sang Eloquent/Query Builder nếu chưa chứng minh tương đương về kiểu bind, NULL, ordering, SQLSTATE, transaction, lock, partial-index conflict predicate và payload trả về.

### 11.4. Dữ liệu mẫu và môi trường test

Chỉ import SQL chuẩn vào database phát triển/test mới, riêng biệt và đã xác nhận đúng tên database. Không chạy thử trên database production hoặc database đang chứa dữ liệu thật.

## 12. Lưu trữ tệp, AI, thanh toán và realtime

### 12.1. Storage

Storage được tích hợp qua Laravel Filesystem và `StorageService`.

- API storage có luồng upload, tạo signed URL và download.
- Upload API hiện xử lý các field văn bản như `filename`, `content`, `visibility` theo hợp đồng controller/service; không mặc định coi multipart file là field `content`.
- Quyền truy cập được kiểm tra trước khi cấp URL.
- `FILESYSTEM_DISK` quyết định disk được sử dụng; cấu hình mẫu là `local`.

Có thể cấu hình disk S3/R2 qua các biến môi trường tương ứng, nhưng việc có cấu hình trong source không chứng minh bucket, credentials hoặc quyền truy cập cloud đã được triển khai/kiểm chứng.

### 12.2. AI

Module AI hỗ trợ:

- Lấy trạng thái dịch vụ.
- Gửi hội thoại và nhận nội dung stream qua SSE.
- Quản lý quota/ngày, lịch sử và phản hồi.
- Xử lý ngữ cảnh và guardrail theo implementation.

Provider và model được điều khiển bởi cấu hình môi trường, ví dụ Gemini hoặc OpenAI. Cần cung cấp API key hợp lệ để gọi provider bên ngoài. Cấu hình provider không đồng nghĩa provider đã được kết nối thành công trong môi trường triển khai. Khi không có provider bên ngoài, nhánh xử lý local/RAG chỉ hoạt động trong phạm vi implementation và dữ liệu tri thức sẵn có; không suy diễn rằng hệ thống đã có hạ tầng vector database hoặc LLM production độc lập.

### 12.3. PRE và thanh toán

Module Billing quản lý gói PRE, quyền lợi, giao dịch, đăng ký PRE và webhook.

- Chế độ `simulation` phục vụ demo/mô phỏng, không thu tiền thật.
- Quyền PRE thực được cấp/gia hạn theo giao dịch webhook hợp lệ.
- Webhook phải được cấu hình secret và thông tin xác thực của nhà cung cấp.
- Không coi một giao dịch demo là thanh toán thành công thực tế.

Các biến PayOS, VNPay và MoMo có trong `.env.example`; tích hợp thực tế còn phụ thuộc cấu hình merchant, credentials, callback URL và kiểm thử đầu-cuối với nhà cung cấp.

### 12.4. Realtime và queue

Source có Laravel event/channel và broadcast wiring. Cấu hình mặc định trong `.env.example` dùng `BROADCAST_CONNECTION=log`; chưa thể xem đây là một broker realtime production đã được cấu hình.

Queue mặc định là `sync`, nghĩa là job được xử lý đồng bộ trong request/process hiện tại, không phải worker nền. Muốn chạy queue nền cần cấu hình queue driver phù hợp, worker, giám sát và retry policy.

## 13. Cấu hình môi trường

Backend đọc cấu hình từ `backend/.env`. Bắt đầu bằng cách sao chép `backend/.env.example` thành `backend/.env`.

Các nhóm biến quan trọng:

| Nhóm             | Biến tiêu biểu                                                                                   | Ý nghĩa                                |
| ---------------- | ------------------------------------------------------------------------------------------------ | -------------------------------------- |
| Laravel          | `APP_ENV`, `APP_KEY`, `APP_DEBUG`, `APP_URL`                                                     | Môi trường và cấu hình ứng dụng        |
| Frontend/CORS    | `FRONTEND_URL`, `FRONTEND_ORIGIN`, `CORS_ALLOWED_ORIGINS`                                        | Origin frontend được phép              |
| Database         | `DB_CONNECTION`, `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `DB_SSLMODE` | Kết nối PostgreSQL                     |
| Session/security | `SESSION_TTL`, `SESSION_IDLE_MINUTES`, `SESSION_SECRET`, `COOKIE_SECRET`, `OTP_SECRET`           | Thời hạn phiên và secret               |
| Cache/queue      | `CACHE_STORE`, `QUEUE_CONNECTION`                                                                | Cache và xử lý job                     |
| Broadcast        | `BROADCAST_CONNECTION`, `REVERB_*`                                                               | Cấu hình broadcast                     |
| Demo             | `DEMO_MODE`                                                                                      | Chế độ demo/OTP thử nghiệm theo policy |
| AI               | `AI_PROVIDER`, `GEMINI_*`, `OPENAI_*`, `AI_TIMEOUT_SECONDS`                                      | Provider, model, API key và timeout    |
| Payment          | `PAYMENT_MODE`, `PAYMENT_WEBHOOK_SECRET`, `PAYOS_*`, `VNPAY_*`, `MOMO_*`                         | Chế độ và credentials thanh toán       |
| Storage          | `FILESYSTEM_DISK`, `AWS_*`, `R2_*`                                                               | Disk và object storage                 |
| Mail/SMS         | `MAIL_MAILER`, `RESEND_API_KEY`, `SCHOLYX_MAIL_FROM`, `SMS_*`                                    | Gửi email/SMS                          |

### 13.1. Nguyên tắc cấu hình

1. Không commit file `.env`.
2. Dùng secret ngẫu nhiên, đủ mạnh và khác nhau giữa local, staging và production.
3. Không dùng fallback secret dành cho development trong production.
4. Cấu hình `CORS_ALLOWED_ORIGINS` đúng origin thực tế; không mở rộng allowlist tùy tiện.
5. Khi đổi host/cổng frontend, cập nhật đồng thời `VITE_API_BASE_URL`, `FRONTEND_ORIGIN` và CORS allowlist.
6. Đặt `APP_DEBUG=false` trong production.
7. Chỉ bật `DEMO_MODE`/`PAYMENT_MODE=simulation` trong môi trường demo có kiểm soát.
8. Giữ thông tin kết nối database, provider AI, payment và storage trong secret manager hoặc environment bảo mật của nền tảng triển khai.

## 14. Cài đặt và chạy local

### 14.1. Yêu cầu trước khi cài

- PHP đáp ứng Composer platform requirements và có PDO PostgreSQL, JSON, mbstring cùng các extension dependency cần thiết.
- Composer 2.
- PostgreSQL.
- Node.js/npm tương thích với Vite và lockfile.
- Git và terminal.

Các bước dưới đây giả định đang làm việc trên database local mới, trống và dành riêng cho Scholyx.

### 14.2. Dựng database

Từ thư mục gốc repository, tạo database PostgreSQL mới, sau đó import SQL chuẩn:

```bash
psql -X -v ON_ERROR_STOP=1 -d <ten_database_moi> -f database/scholyx_database.sql
```

Thay `<ten_database_moi>` bằng tên database thực tế. Lệnh trên chỉ dành cho database mới/trống. Không chạy vào database production hoặc database đã có dữ liệu. Không chạy hàng loạt script lịch sử trong `database/migrations/` sau khi đã import SQL chuẩn.

### 14.3. Cấu hình và khởi chạy backend

```bash
cd backend
cp .env.example .env
```

Sửa `.env` để khớp PostgreSQL local, ví dụ:

```env
APP_ENV=local
APP_DEBUG=true
APP_URL=http://localhost:4000

DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=scholyx
DB_USERNAME=postgres
DB_PASSWORD=your_local_password

FRONTEND_ORIGIN=http://localhost:3000
CORS_ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000
```

Thiết lập các secret local riêng cho session, cookie và OTP; không dùng giá trị ví dụ trong `.env.example` làm secret production.

Cài dependency và kiểm tra môi trường:

```bash
composer install
composer check-platform-reqs
php artisan key:generate
php artisan scholyx:health
```

Đảm bảo các thư mục runtime Laravel có quyền ghi, gồm:

```text
backend/bootstrap/cache
backend/storage/framework/cache/data
backend/storage/framework/sessions
backend/storage/framework/views
backend/storage/logs
```

Chạy backend:

```bash
php artisan serve --host=127.0.0.1 --port=4000
```

Health endpoint:

```text
http://localhost:4000/api/health
```

### 14.4. Cấu hình và khởi chạy frontend

Mở terminal khác:

```bash
cd frontend
npm ci
```

Tạo/cập nhật biến môi trường frontend nếu cần:

```env
VITE_API_BASE_URL=http://localhost:4000
```

Chạy Vite:

```bash
npm run dev
```

Frontend mặc định truy cập tại:

```text
http://localhost:3000
```

### 14.5. Build frontend

```bash
cd frontend
npm ci
npm run lint
npm run build
```

Kết quả build nằm trong thư mục output do Vite cấu hình. Khi triển khai static frontend, cấu hình web server phục vụ đúng thư mục build và fallback route SPA theo cấu hình hosting.

## 15. Kiểm thử và kiểm tra sức khỏe

### 15.1. Backend

Từ thư mục `backend/`:

```bash
composer test
```

Hoặc:

```bash
vendor/bin/phpunit
```

Test tích hợp có thể yêu cầu PostgreSQL fixture riêng và điều kiện kết nối cụ thể. Trước khi chạy, đọc `phpunit.xml`, `.env.testing`, test helper và các test database để xác nhận:

- Database đích là database test riêng.
- Không trỏ vào database production hoặc dữ liệu người dùng.
- User database có quyền phù hợp.
- Cấu hình socket/host và URL database đúng yêu cầu test.

### 15.2. Frontend

Từ thư mục `frontend/`:

```bash
npm run lint
npm run test:registry
npm run test:content
npm run test:review
npm run build
```

### 15.3. Health checks

| Kiểm tra                  | Cách thực hiện                 |
| ------------------------- | ------------------------------ |
| Laravel health            | `GET /up`                      |
| Scholyx API health        | `GET /api/health`              |
| Artisan health            | `php artisan scholyx:health`   |
| Dependency PHP            | `composer check-platform-reqs` |
| Frontend type check       | `npm run lint`                 |
| Frontend production build | `npm run build`                |

Kết quả health check chỉ phản ánh những thành phần mà command/endpoint đó thực sự kiểm tra; không thay thế kiểm thử end-to-end với email, payment, AI provider hoặc object storage bên ngoài.

## 16. Triển khai và vận hành

### 16.1. Web server

- Backend document root phải trỏ vào `backend/public`.
- Không expose `.env`, `vendor/`, source nội bộ hoặc thư mục runtime ra web.
- Nếu triển khai dưới subdirectory, giữ middleware chuẩn hóa path và kiểm tra base path, cookie path, CORS và URL frontend/backend.
- Bật HTTPS trong môi trường thật; cookie session cần Secure khi chạy production.
- Cấu hình PHP upload/body limits phù hợp với giới hạn ứng dụng.

### 16.2. Database

- Dùng PostgreSQL tương thích với các tính năng SQL trong schema và repository.
- Cấp quyền database theo nguyên tắc least privilege.
- Thiết lập backup, restore drill, giám sát dung lượng và kết nối.
- Không chạy SQL schema chuẩn lên database đang hoạt động.
- Mọi thay đổi schema cần có kế hoạch migration/rollback riêng, kiểm thử trên bản sao dữ liệu trước khi production.

### 16.3. Cache, queue, logging

- Cache mặc định trong cấu hình mẫu là file.
- Queue mặc định là sync.
- Cấu hình log, retention, quyền ghi và giám sát lỗi theo môi trường.
- Nếu chuyển sang queue nền hoặc cache tập trung, phải triển khai driver, worker, retry, timeout và monitoring tương ứng.

### 16.4. CORS và cookie

Frontend và backend cần dùng hostname nhất quán để cookie hoạt động đúng. Cấu hình chính xác origin frontend trong CORS allowlist. Khi chạy HTTPS/proxy, kiểm tra trusted proxy, scheme, cookie Secure, SameSite và header forwarding.

### 16.5. Windows / XAMPP / Laragon

Repository có script hỗ trợ trong `scripts/windows/`, gồm các nhóm kiểm tra môi trường, setup, start/stop và test. Đọc nội dung script trước khi chạy, bảo đảm terminal đang ở đúng thư mục và database được chọn là database local/test cô lập. Apache document root hoặc alias phải trỏ tới `backend/public`.

## 17. Giới hạn và các tích hợp cần cấu hình thực tế

Các nội dung dưới đây không nên được xem là đã sẵn sàng production chỉ vì có class, route hoặc biến cấu hình trong source:

- **Email/SMS:** cần cấu hình mailer/provider, credentials, sender và callback thực tế; luồng gửi mail thực cần được kiểm thử.
- **AI provider:** cần API key, model, quota và kiểm thử provider thực tế; cấu hình mẫu không xác nhận kết nối đã hoạt động.
- **Payment:** cần merchant account, secret, webhook URL, allowlist/IP policy (nếu provider yêu cầu), chữ ký và kiểm thử giao dịch đầu-cuối. Chế độ simulation không thu tiền.
- **Object storage:** cần bucket, credentials, endpoint, policy và kiểm thử upload/download thật nếu dùng S3/R2.
- **Broadcast/realtime:** cần broker/server và cấu hình broadcast tương ứng; cấu hình log không phải realtime broker.
- **Queue nền:** cần queue driver, worker và cơ chế giám sát; `sync` xử lý đồng bộ.
- **Proxy/CDN:** cần kiểm thử buffering SSE, forwarding headers, timeout và giới hạn request trên hạ tầng thực.
- **Production deployment:** cần kiểm thử giao diện trên trình duyệt, cấu hình web server/PHP thực tế, backup/restore, giám sát, bảo mật và tải trước khi đưa vào sử dụng.

Không suy diễn rằng các tích hợp bên ngoài đã hoạt động chỉ từ sự hiện diện của adapter, route hoặc cấu hình mẫu.

## 18. Tài liệu và nguồn kỹ thuật

Các nguồn nên được dùng theo thứ tự ưu tiên:

1. **Implementation hiện hành:** source trong `backend/`, `frontend/`, `database/scholyx_database.sql`, lockfiles và test.
2. **Tài liệu hệ thống:** `docs/SCHOLYX_SYSTEM_DOCUMENTATION.md` là tài liệu kỹ thuật chi tiết đi kèm repository.
3. **Tài liệu thiết kế:** `Tai-Lieu-thiet-ke-he-thong/` chứa tài liệu yêu cầu, sơ đồ, use case, class diagram và thiết kế dữ liệu lịch sử. Các tài liệu này hữu ích để hiểu bối cảnh nhưng không thay thế implementation khi xác định hành vi hiện tại.

Khi cập nhật hệ thống, hãy sửa tài liệu để phản ánh hành vi đã được triển khai và kiểm chứng. Không mô tả một tính năng là đang hoạt động nếu mới chỉ có thiết kế, cấu hình mẫu hoặc interface chưa được kết nối.
