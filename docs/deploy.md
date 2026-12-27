# Triển khai PELA

Các lệnh dưới đây do người giữ tài khoản chạy. Không đưa giá trị secret vào lệnh, chat hay commit. Biến môi trường và cách chạy
Docker: [backend/README.md](../backend/README.md#triển-khai-docker).

## 1. Backend trên Cloud Run

Chọn vùng **cùng vùng với Supabase** (mỗi câu SQL là một lượt mạng). Ví dụ dưới dùng `asia-southeast1`.

1. Đẩy image (chạy ở gốc repo):

   ```bash
   docker build -f backend/Dockerfile -t asia-southeast1-docker.pkg.dev/PROJECT_ID/pela/backend:v1.0.0 .
   docker push asia-southeast1-docker.pkg.dev/PROJECT_ID/pela/backend:v1.0.0
   ```

2. Tạo trong Secret Manager: `db-password`, `supabase-service-role-key`, `gemini-api-key`, `smtp-password` và `fcm-key` (nội dung tệp service
   account). Cho service account của Cloud Run quyền *Secret Manager Secret Accessor*.
3. Các biến không bí mật (`DB_URL`, `DB_USER`, `SUPABASE_*`, `CORS_ALLOWED_ORIGINS`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`,
   `MAIL_FROM`, `FCM_SERVICE_ACCOUNT_PATH=/secrets/fcm/key.json`) ghi vào một tệp YAML **ngoài repo**.
4. Triển khai (hoặc chạy `tools/deploy/cloud-run.ps1`, script làm bước 1 đến 4 từ một tệp env, không in secret; thêm
   `-CheckOnly` để chỉ kiểm tệp env):

   ```bash
   gcloud run deploy pela-backend \
     --image asia-southeast1-docker.pkg.dev/PROJECT_ID/pela/backend:v1.0.0 \
     --region asia-southeast1 --allow-unauthenticated --port 8080 \
     --memory 1Gi --cpu 1 --min-instances 1 --max-instances 1 --no-cpu-throttling \
     --env-vars-file /duong/dan/ngoai/repo/pela-env.yaml \
     --set-secrets "DB_PASSWORD=db-password:latest,SUPABASE_SERVICE_ROLE_KEY=supabase-service-role-key:latest,GEMINI_API_KEY=gemini-api-key:latest,SMTP_PASSWORD=smtp-password:latest,/secrets/fcm/key.json=fcm-key:latest" \
     --startup-probe "httpGet.path=/actuator/health/liveness,periodSeconds=10,failureThreshold=24,timeoutSeconds=5" \
     --liveness-probe "httpGet.path=/actuator/health/liveness,periodSeconds=30,timeoutSeconds=5"
   ```

- `min = max = 1` vì job nền, phiên khôi phục mật khẩu và bộ đếm gửi mã nằm trong một tiến trình (ADR 0006, 0016).
- `--no-cpu-throttling` để job nền (chấm Writing, bảng xếp hạng, nhắc học, gửi email) vẫn chạy khi không có request.
- Probe dùng `/actuator/health/liveness`, **không** dùng `/actuator/health`: mục sau trả 503 khi mail hay Storage lỗi, và khởi động
  lại container không sửa được các lỗi đó.
- Backend tự chạy migration còn thiếu khi khởi động: sao lưu DB trước.
- **Chỉ dùng chung DB với dev cho bản demo hoặc staging.** Profile `prod` khởi động được trên DB đã nạp seed dev
  (`R__dev_seed*.sql`), nhưng dữ liệu mẫu, learner giả và tài khoản admin mẫu `seed-admin@pela.local` (không có mật khẩu nên không
  đăng nhập được) vẫn hiện trên bản triển khai. Bản chính thức dùng project Supabase riêng, không nạp seed.
- Khi dùng chung DB:
  - Không chạy `bootRun` (profile `dev`) từ nhánh có migration `V` chưa merge: migration đó được áp ngay vào DB chung. Nếu sau này
    nội dung nó đổi (lệch checksum), hoặc một migration số nhỏ hơn được merge sau, Flyway báo lỗi và bản triển khai không khởi động
    được. Cần thử migration mới thì dùng project Supabase khác. Đổi `spring.flyway.table` hay schema không thay được: migration ghi
    thẳng vào schema `public` và gắn trigger vào `auth.users`.
  - Không chạy `bootRun` cùng lúc với bản triển khai: job nền của hai backend sẽ cùng xử lý một DB.

## 2. Kiểm tra sau khi lên

1. Log khởi động có `EmailPort=SMTP(host=…)`, `PushPort=FCM(project=…)`, `Storage buckets OK: …`. Thấy `LOG` nghĩa là thiếu cấu hình.
2. `GET /actuator/health` trả `UP` cho `db`, `mail`, `storage`.
3. Thử thật: quên mật khẩu, tải ảnh đại diện, nộp một bài Writing, nhận một push.

## 3. Phương án dự phòng: máy cá nhân + Cloudflare Tunnel

```bash
docker run --env-file backend/.env.prod -p 8080:8080 pela-backend
cloudflared tunnel --url http://localhost:8080
```

Địa chỉ tunnel tạm đổi mỗi lần chạy: phải build lại admin-web và app với địa chỉ mới. Máy phải bật suốt buổi demo.

## 4. Admin-web

| Mục | Giá trị |
|---|---|
| Root directory | `frontend` |
| Build | `pnpm install --frozen-lockfile && pnpm --filter admin-web build` |
| Output | `apps/admin-web/dist` |
| Biến khi build | `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (chỉ anon key) |

Admin-web dùng đường dẫn phía trình duyệt nên máy chủ tĩnh phải trả `index.html` cho mọi đường dẫn, nếu không tải lại trang
sẽ ra 404. Netlify đọc `apps/admin-web/public/_redirects`; Vercel đọc `frontend/vercel.json`; Cloudflare Pages tự làm khi không có
`404.html`. Sau khi có tên miền, thêm vào `CORS_ALLOWED_ORIGINS` của backend rồi triển khai lại.

## 5. App Android

Bản release ký bằng khoá riêng của dự án. Mật khẩu chỉ nằm trong biến môi trường của terminal đang build, không ghi vào tệp nào.
Thư mục `android/` do prebuild sinh ra và bị gitignore, nên cấu hình ký được truyền lúc build bằng tham số
`android.injected.signing.*` của Android Gradle Plugin; prebuild lại không làm mất gì.

1. **Phiên bản.** Tăng `expo.version` và `expo.android.versionCode` trong `frontend/apps/mobile/app.json` (versionCode tăng 1 mỗi
   bản phát hành).
2. **Biến ký** (zsh, cùng một terminal cho mọi bước sau). Keystore PKCS12 dùng chung một mật khẩu cho kho và khoá:
   ```bash
   read -s "PELA_KEYSTORE_PASSWORD?Mật khẩu keystore: "; echo
   export PELA_KEYSTORE_PASSWORD PELA_KEY_PASSWORD="$PELA_KEYSTORE_PASSWORD"
   export PELA_KEYSTORE_PATH=~/Documents/SE121/secrets/pela-release.jks PELA_KEY_ALIAS=pela-release
   ```
3. **Tạo keystore** (chỉ một lần; để ngoài repo, không commit):
   ```bash
   mkdir -p "$(dirname "$PELA_KEYSTORE_PATH")" && chmod 700 "$(dirname "$PELA_KEYSTORE_PATH")"
   keytool -genkeypair -v -storetype PKCS12 -keystore "$PELA_KEYSTORE_PATH" -alias "$PELA_KEY_ALIAS" \
     -keyalg RSA -keysize 2048 -validity 10000 \
     -storepass:env PELA_KEYSTORE_PASSWORD -keypass:env PELA_KEY_PASSWORD -dname "CN=PELA, OU=SE121, O=UIT, C=VN"
   ```
   Lưu mật khẩu trong trình quản lý mật khẩu và sao lưu tệp keystore ra nơi an toàn khác máy build. Mất keystore hoặc mật khẩu
   thì không phát hành bản cập nhật cùng chữ ký được nữa.
4. **SHA cho Firebase.** Lấy SHA-1 và SHA-256:
   ```bash
   keytool -list -v -keystore "$PELA_KEYSTORE_PATH" -alias "$PELA_KEY_ALIAS" -storepass:env PELA_KEYSTORE_PASSWORD
   ```
   Thêm cả hai vào app Android `vn.edu.uit.pela` trên Firebase, rồi tải lại `google-services.json` đặt vào `frontend/apps/mobile`
   (không commit). Thiếu SHA của khoá release thì đăng nhập Google trên bản release lỗi.
5. **Prebuild.** Trong `frontend/apps/mobile`: `npx expo prebuild --platform android`. Tắt Metro trước khi build.
6. **Build.** Trong `frontend/apps/mobile/android`, truyền URL backend (HTTPS, không có `/v1`) chỉ cho lần build này; biến trên dòng
   lệnh được ưu tiên hơn `.env`, nên `.env` cho dev giữ nguyên. Các biến `EXPO_PUBLIC_SUPABASE_URL`,
   `EXPO_PUBLIC_SUPABASE_ANON_KEY`, `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` cũng phải trỏ đúng môi trường thật (đặt trên dòng lệnh hoặc
   kiểm tra trong `.env`).
   ```bash
   EXPO_PUBLIC_API_BASE_URL="https://<backend>" ./gradlew assembleRelease \
     -Pandroid.injected.signing.store.file="$PELA_KEYSTORE_PATH" \
     -Pandroid.injected.signing.store.password="$PELA_KEYSTORE_PASSWORD" \
     -Pandroid.injected.signing.key.alias="$PELA_KEY_ALIAS" \
     -Pandroid.injected.signing.key.password="$PELA_KEY_PASSWORD"
   ```
   APK ở `android/app/build/outputs/apk/release/app-release.apk`.
7. **Kiểm tra APK** (`apksigner`, `aapt` nằm trong `$ANDROID_HOME/build-tools/<phiên bản>/`):
   ```bash
   apksigner verify --print-certs app/build/outputs/apk/release/app-release.apk
   aapt dump badging app/build/outputs/apk/release/app-release.apk | head -1
   ```
   SHA-256 của chứng chỉ phải trùng với `keytool -list`; chứng chỉ `CN=Android Debug` nghĩa là tham số ký không được truyền, không
   phát hành bản đó. Dòng đầu của `aapt` phải có đúng `versionCode` và `versionName`.

Bản release ký khác khoá với bản dev nên không cài đè được: phải gỡ bản dev trước (mất dữ liệu cục bộ của app).

## 6. Gắn tag

Sau khi mục 2 đạt và `develop` đã vào `main`: `git tag -a v1.0.0 -m "PELA 1.0.0"` rồi `git push origin v1.0.0`.
