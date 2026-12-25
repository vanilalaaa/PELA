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

1. Đặt `EXPO_PUBLIC_API_BASE_URL` (HTTPS), `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`; đặt
   `google-services.json` vào `frontend/apps/mobile` (không commit).
2. Trong `frontend/apps/mobile`: `npx expo prebuild -p android`, rồi trong `android/`: `./gradlew assembleRelease`.
3. Dự án do prebuild sinh ra ký bản release bằng **khoá debug**: đủ để cài thử và demo, không dùng để phát hành. Đăng nhập Google cần
   SHA-1 của đúng khoá đã ký.

## 6. Gắn tag

Sau khi mục 2 đạt và `develop` đã vào `main`: `git tag -a v1.0.0 -m "PELA 1.0.0"` rồi `git push origin v1.0.0`.
