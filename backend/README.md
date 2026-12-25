# PELA backend

Spring Boot 3 / Java 21, modular monolith Clean Architecture (`com.pela.<module>.<layer>`). Quy tắc chung: [AGENTS.md](../AGENTS.md), quy trình: [CONTRIBUTING.md](../CONTRIBUTING.md).

## Chạy

```bash
./gradlew bootRun          # profile dev mặc định; đọc backend/.env (xem ../.env.example)
```

Windows PowerShell dùng `.\gradlew.bat` thay cho `./gradlew`.

### Chạy với frontend ở máy

1. Cần JDK 21. Tạo `backend/.env` và điền giá trị theo mẫu [`.env.example`](../.env.example); lấy giá trị dev từ người giữ
   project Supabase, không gửi qua PR hay commit.
   - Bắt buộc: `DB_URL`, `DB_USER`, `DB_PASSWORD`, `SUPABASE_JWT_ISSUER`, `SUPABASE_JWKS_URL`, `SUPABASE_URL`,
     `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
   - `GEMINI_API_KEY`: cần cho chấm Writing, tạo đề và audio Listening. Các biến `SMTP_*`, `FCM_SERVICE_ACCOUNT_PATH` để
     trống thì backend chỉ ghi log.
2. Trong `backend/`, chạy `bootRun`. Backend nghe ở `http://localhost:8080`; kiểm bằng `/actuator/health`, xem API ở
   `/swagger-ui.html`.
3. Profile `dev` tự chạy migration và nạp seed `db/seed` vào **chính DB trong `DB_URL`**. Dùng DB chung thì báo nhóm trước.
   Muốn bỏ seed: đặt `FLYWAY_LOCATIONS=filesystem:../db/migrations`.
4. Admin-web: đặt `VITE_API_BASE_URL`; CORS của profile `dev` đã cho `http://localhost:5173`. Máy ảo Android gọi máy tính
   bằng `10.0.2.2` thay cho `localhost`.

## Test

| Lệnh | Chạy gì |
|---|---|
| `./gradlew build` | Compile, mọi unit test, ArchUnit, test tích hợp Testcontainers (cần Docker đang chạy), JaCoCo. **Không** gồm test `@Tag("external")`. |
| `./gradlew test` | Như trên, không đóng gói. |
| `./gradlew externalTest` | Chỉ test `@Tag("external")`: gọi dịch vụ thật, tốn quota, không chạy trong CI. |

### Test external (Gemini thật)

`GeminiExternalTest` gọi Gemini thật để xác nhận định dạng request/response của 3 adapter (`generateContent` structured output, `embedContent` 768 chiều, TTS qua Interactions API).

1. Có Gemini API key: biến môi trường `GEMINI_API_KEY`, hoặc dòng `GEMINI_API_KEY=` trong `backend/.env`. Test không in key ra.
2. Tuỳ chọn đổi model (mặc định theo seed: `gemini-3.8-flash` từ V6, `gemini-embedding-001`): `GEMINI_TEXT_MODEL`, `GEMINI_EMBEDDING_MODEL`.
3. Kiểm TTS cần đặt `GEMINI_TTS_MODEL` (model mặc định của hệ thống là `gemini-3.8-flash-tts`, seed ở migration V5; `gemini-3.8-flash-lite-tts` là dự phòng). Không đặt thì test TTS được bỏ qua, hai test còn lại vẫn chạy.
4. Hai biến thể request TTS đang chờ xác nhận: `GEMINI_TTS_VARIANT` = `SPEECH_CONFIG` (mặc định, theo hướng dẫn) hoặc `STRUCTURED_SPEECH_CONFIG` (theo tham chiếu). Chạy cả hai rồi gửi kết quả; biến thể sai sẽ bị xoá.
5. Chạy trên Windows (PowerShell, trong thư mục `backend/`):

```powershell
$env:GEMINI_API_KEY = "<key>"            # bỏ qua nếu đã có trong backend\.env
$env:GEMINI_TTS_MODEL = "gemini-3.8-flash-tts"
$env:GEMINI_TTS_VARIANT = "SPEECH_CONFIG"   # rồi chạy lại với STRUCTURED_SPEECH_CONFIG
.\gradlew.bat externalTest --rerun-tasks
```

`--rerun-tasks` để Gradle không bỏ qua vì "up-to-date" khi chỉ đổi biến môi trường. Lỗi từ Gemini được log dạng `HTTP <mã> <status> <message>` (không log key, không log nội dung bài viết).

File audio sinh ra được lưu ở `backend/build/external-test-tts.wav` để nghe thử.

## AI (shared ports, adapter ở `platform/adapter/out`)

- `SettingsPort` (system_setting, cache 5 phút), `PromptTemplatePort` (prompt_template active, cache 5 phút, render `{{x}}`).
- `LlmPort` → Gemini `generateContent` + structured output; `EmbeddingPort` → `embedContent`, vector chuẩn hoá L2; `TtsPort` → Interactions API; `ContentFilterPort` → danh sách từ cấm trong `src/main/resources/content-filter/`.
- Model, ngưỡng an toàn, số chiều đọc từ system_setting (`ai.*`); không hard-code. Không log prompt hay bài viết của learner.

## Storage buckets (Supabase, tạo tay)

Flyway không quản lý schema storage; nhóm tạo bucket trên Supabase Dashboard (Storage → New bucket).

| Bucket | Đọc | Ghi | Dùng cho |
|---|---|---|---|
| `imports` | riêng tư (URL ký) | backend | tệp Admin nhập, audio nghe thử (SEC-7) |
| `listening-audio` | riêng tư (URL ký) | backend | audio bài nghe đã lưu (BR-37) |
| `avatars` | riêng tư (URL ký) | backend | ảnh đại diện |
| `app-report-screenshots` | riêng tư (URL ký, chỉ Admin) | app, bằng URL ký do backend cấp | ảnh chụp báo cáo sự cố (UC-31, SEC-7) |
| `vocabulary-media` | **công khai** | backend | ảnh/audio từ vựng, đường dẫn `{topicId}/{uuid}.{ext}` (ADR 0010) |

Tạo `vocabulary-media`:

1. Storage → New bucket → tên `vocabulary-media`, bật **Public bucket**.
2. Không thêm policy INSERT/UPDATE/DELETE cho `anon`/`authenticated`: chỉ service role của backend ghi.
3. Giới hạn kích thước và MIME (tuỳ chọn): `image/png`, `image/jpeg`, `image/webp`, `audio/mpeg`.
4. Kiểm tra: mở `https://<project>.supabase.co/storage/v1/object/public/vocabulary-media/<path>` của một tệp thử.

Tạo `app-report-screenshots`: bucket **không** public, không thêm policy cho `anon`/`authenticated`, giới hạn tệp 2 MB, MIME
`image/jpeg`, `image/png`. Nên đặt giới hạn này: app tải thẳng lên Storage nên đây là chỗ duy nhất chặn tệp lớn trước khi ghi.

## Push Android (FCM)

1. Firebase Console → tạo project → thêm app Android (package của mobile).
2. Project settings → Service accounts → Generate new private key. Để tệp JSON ngoài repo.
3. Đặt `FCM_SERVICE_ACCOUNT_PATH` là đường dẫn tới tệp đó rồi khởi động lại. Log ghi `PushPort=FCM(project=…)` là đã bật; `PushPort=LOG` là chưa.

Để trống hoặc tệp đọc không được thì backend chỉ ghi log, không gửi (ADR 0009).

## Email, log khởi động và health

Email do backend gửi, mẫu và ảnh: [docs/email](../docs/email/README.md).

Khi khởi động, log cho biết adapter nào đang dùng (không in tài khoản, mật khẩu hay key):

| Dòng log | Ý nghĩa |
|---|---|
| `EmailPort=SMTP(host=…)` / `EmailPort=LOG` | gửi thật / thiếu `SMTP_HOST`, không gửi |
| `PushPort=FCM(project=…)` / `PushPort=LOG` | gửi thật / thiếu hoặc không đọc được tệp service account |
| `Storage buckets OK: …` | đủ bucket, đúng công khai/riêng tư; ngược lại là cảnh báo nêu bucket sai |

`GET /actuator/health` hiện trạng thái `db`, `mail`, `storage`, không trả chi tiết cho ai; nguyên nhân DOWN nằm trong log. `mail` là `UNKNOWN` khi chưa cấu hình
SMTP. `mail` hoặc `storage` DOWN thì endpoint trả 503, nên kiểm tra sống của container dùng `/actuator/health/liveness`. Kết quả
`mail` và `storage` được giữ 2 phút.

## Triển khai (Docker)

Image chạy profile `prod`: mọi cấu hình lấy từ biến môi trường, tắt Swagger, chạy bằng user không phải root.

```bash
# Chạy ở gốc repo vì image cần cả db/migrations
docker build -f backend/Dockerfile -t pela-backend .
docker run --env-file backend/.env.prod -p 8080:8080 pela-backend
```

`--env-file` không hiểu dấu nháy: viết `KEY=value`, không viết `KEY="value"`. Tệp `.env.*` đã được git bỏ qua.

| Biến | Bắt buộc | Ghi chú |
|---|---|---|
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | có | Session pooler hoặc Direct connection, không dùng Transaction pooler |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | có | |
| `SUPABASE_JWT_ISSUER`, `SUPABASE_JWKS_URL` | có | đổi loại khóa ký ở Supabase thì đọc mục "Đổi khóa ký JWT" |
| `GEMINI_API_KEY` | có | |
| `CORS_ALLOWED_ORIGINS` | có | origin của admin-web, cách nhau bởi dấu phẩy |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `MAIL_FROM` | không | thiếu `SMTP_HOST` thì mã khôi phục mật khẩu, OTP và email khoá tài khoản không được gửi |
| `MAIL_ASSET_URL`, `MAIL_LOGO_URL` | không | ảnh trong email, mặc định suy từ `SUPABASE_URL` |
| `FCM_SERVICE_ACCOUNT_PATH` | không | gắn tệp vào container: `-v /duong/dan/fcm.json:/run/secrets/fcm.json:ro`, biến là `/run/secrets/fcm.json`; uid 10001 phải đọc được tệp |
| `PORT`, `DB_POOL_SIZE`, `FLYWAY_LOCATIONS` | không | mặc định 8080, 5, `/app/db/migrations` |

Trước lần triển khai đầu:

- Sao lưu DB: backend tự chạy migration còn thiếu khi khởi động. Image không chứa seed dev, nên Topic, Lesson và từ vựng phải nạp riêng.
- Tạo đủ các bucket ở mục Storage buckets.
- Đặt backend **cùng vùng** với Supabase. Mỗi câu SQL tốn một lượt đi về mạng: chạy ở máy cá nhân tới Supabase khoảng 200 ms
  một câu, nên nộp một bài Lesson (khoảng 28 câu) vẫn mất chừng 6 giây (API-86). Ghi nhiều dòng thì dùng `batchUpdate`, không lặp
  `update`; `LessonIT` đếm số câu lệnh để chặn lỗi này quay lại.
- Nên chạy **một** container: job nền (chấm Writing, bảng xếp hạng, nhắc học, dọn dẹp) chạy ngay trong backend, chưa thử khi chạy
  nhiều bản cùng lúc.
- Đặt reverse proxy có HTTPS ở trước. Kiểm tra sống bằng `GET /actuator/health/liveness`.
- Các bước cụ thể cho Cloud Run, admin-web và app: [docs/deploy.md](../docs/deploy.md).

### Đổi khóa ký JWT

Backend chỉ nhận access token ký bằng thuật toán khai ở `spring.security.oauth2.resourceserver.jwt.jws-algorithms`, hiện là
`ES256` (API-81).

- Xoay sang khóa mới **cùng loại** ES256: không phải sửa gì, khóa mới lấy từ JWKS.
- Đổi sang **loại khóa khác** (ví dụ RS256): không sửa cấu hình thì mọi API cần đăng nhập trả 401 `INVALID_TOKEN`. Trước khi
  đổi, khai cả hai (`jws-algorithms: ES256,RS256`) trong `application.yml` và `application-prod.yml`, sửa
  `SupabaseJwtAlgorithmTest` rồi triển khai; khi token cũ đã hết hạn thì bỏ thuật toán cũ.
- Không dùng HS256 / JWT secret (AGENTS.md mục 7).
