# Backlog

Việc đã biết phải làm nhưng chưa tới lượt. Khi bắt đầu một mục, ghi mã UC/BR liên quan vào PR và xoá mục khỏi đây.

## Đã chốt lô A–H (07/12/2026) - việc cần làm

Kết luận từng điểm ở `docs/api-requests.md` (bảng "Quyết định đã chốt" K1–K37 và "Đối chiếu lô G" C1–C14), cách hiểu SRS ở
ADR 0008–0012. K34–K37 chốt 16/12/2026.

- **Buổi chạy thử Supabase dev (K2):** gom V20–V22, ban/unban, signed upload, Gemini thật vào MỘT buổi có người dùng tham
  gia. Chuẩn bị trước: lệnh `pg_dump` backup, danh sách từng bước, số lượt Gemini dự kiến. Không chạy khi chưa được đồng ý.
- **Còn chờ người dùng:** thông tin SMTP (K22/C11), email hỗ trợ (K19), cấu hình Firebase (K20), tạo bucket
  `vocabulary-media` (K1).
- **Đã chốt 10/12:** lọc `source` ở app-reports (C14, làm); API-17 tách `sync/push` + `sync/pull`, chốt openapi trước,
  code sau lô A–H; API-25 thay bằng `/me/reauth` + `/me/reauth/otp` và quy tắc tài khoản chỉ Google (ADR 0013).
- **Chưa chốt:** các điểm "Tự quyết, cần xác nhận" của lô 2.
- **Mobile, ADR 0013 (backend xong 10/12):** `AccountRepository` đổi sang `/me/reauth` (+ `/me/reauth/otp`), gửi
  `reauthToken` cho đổi email, đổi mật khẩu, xoá tài khoản; tài khoản Google (`hasPassword = false`) xoá bằng OTP email
  thay cho gõ "XÓA"; ẩn đổi email/mật khẩu khi `hasPassword = false`. Cần màn nhập OTP (Figma).

## Roadmap / Final Test / Placement (P11–P15)

- **Lưu đáp án giữa chừng cho bài thi online (Placement, Level-Up, Final Test):** start đã trả lại lượt `in_progress`
  còn hạn (`resumed = true`), quá hạn thì đóng `expired` và chấm. Chưa có endpoint lưu đáp án giữa chừng nên làm tiếp
  chỉ trả lại bộ câu, không trả đáp án đã chọn; nếu cần thì thêm `PUT .../{attemptId}/answers` ghi vào `answer_log`.
- **Lô 3 (11/12/2026) - backend xong K6, K7, K23, K24, K27:**
  - K6: chỉ lên cấp khi mọi Topic đã phát hành của cấp đều completed; hết C2 chỉ đánh dấu completed; thông báo
    `level_completed` (payload {level, nextLevel}). Mobile chưa hiển thị thông báo theo `type` - cần thêm chữ cho loại này.
  - K7: đã đúng sẵn (`placeAt` chỉ đánh dấu completed các cấp thấp hơn, không thêm từ vào kho ôn).
  - K23: dùng lại từ theo (lower(trim(word)), part_of_speech), xem dòng K23 ở `docs/api-requests.md`. Index
    `uq_vocab_curated` dùng `coalesce(part_of_speech, '')` nên NULL không làm thủng khoá; `part_of_speech` so khớp không
    phân biệt hoa thường ở tầng ứng dụng (index thì có). Sửa nội dung từ dùng chung áp dụng cho mọi Topic; đổi chữ/từ
    loại của từ dùng chung → 409 `WORD_SHARED`.
  - K24: Topic đã phát hành không sửa `partOfSpeech`; `DELETE /admin/topics/{id}` xoá hẳn Topic nháp (từ không còn ai
    dùng cũng bị xoá).
  - K27: `GET`/`PUT /admin/survey-mapping` thay cả bảng luật (luật cũ tắt, giữ dòng).
  - Admin-web cần nối: severity `info` + `details` của issue nhập lộ trình, nút xoá Topic nháp, trang ánh xạ khảo sát.
- **Tách từ theo nghĩa (sense) cho từ nhiều nghĩa cùng từ loại — sau R1.0.**
- **Đồng bộ Challenge làm offline (UC-21 A1, BR-23):** app sinh phiên offline bằng `composeChallenge` + `generateItems`
  với seed = fnv1a32("{userId}:{date}:{type}") và session_id = `deterministicQuestionId(seed, 0)`. Backend nhận
  phiên này qua `POST /sync/push` (`offlineSession`, 19/12/2026); mobile đã sinh và gửi. Nhiễu của app offline phải lấy từ cùng kho từ cấp hiện tại
  thì mới ra đúng bộ câu như server.
- **Lô 4 (11/12/2026) - backend xong K8, K9, K10 (ADR 0008):**
  - K8: `/practice/hub` trả `challenge.type` của hôm nay (Chủ nhật thiếu từ thì `daily`).
  - K9: Weekly = thẻ đến hạn → thẻ khác trong pool → từ đã học trong Lesson chưa vào pool (nguồn `new_vocab`) → lặp
    lại; dưới `challenge.weekly.min_words` (10, migration V25) từ khác nhau thì Chủ nhật đó phát Daily (cả
    `/challenge/weekly` lẫn `/challenge/daily` trả phiên `type = daily`). Bỏ 409 `NO_REVIEW_VOCABULARY`.
    `composeChallenge` (TS) và `ChallengeComposer` (Java) thêm `learnedVocab`, test vector chung có ca mới.
  - K10: nộp lại phiên đã hoàn thành → 200 `alreadyCompleted = true` với kết quả đã lưu; 409 `ALREADY_COMPLETED` chỉ
    khi cùng ngày có phiên khác đã hoàn thành.
  - Mobile (khi làm Challenge offline): dựng phiên Chủ nhật theo cùng luật K9 (cần danh sách từ đã học và
    `challenge.weekly.min_words`), xử lý `alreadyCompleted` thay cho 409 khi gửi lại từ outbox.
- **Yêu cầu API từ PR mobile #37 (chốt 20/12/2026):**
  - API-59: backend xong. `GET /challenge/daily|weekly` trả `correctAnswer` và `word` cho từng câu để app báo đúng/sai ngay
    như Lesson và Listening; server vẫn chấm lại khi nộp (BR-23). Mobile: bỏ DTO tạm `PENDING API-59`.
  - API-60: backend xong. `POST /challenge/{id}/complete` trả `reviewWords` (từ của câu sai), `GET /challenge/daily|weekly` cũng
    trả khi phiên đã xong. App dùng danh sách này thay vì tự lập từ câu sai.
  - API-61: backend xong. `LeaderboardEntry.cefrLevel`; `featuredBadges` giữ nguyên vì BR-22 và UC-04 POST-2 yêu cầu huy hiệu
    đã chọn hiện trên Xếp hạng. Chốt 22/12/2026: mobile hiện lại huy hiệu (GAP-95).
- **Home summary (backend xong 23/12/2026):** `vocabulary` đếm từ của cấp trong kho ôn (từ chỉ vào kho sau khi đạt Final Test,
  nên tiến độ này đứng yên trong lúc học Lesson), có thêm `overall` (API-79). **Còn lại ở mobile:** đọc `overall`; server giả
  (`homeHandlers.ts`) vẫn đếm Lesson.
- **Chủ đề Writing theo sở thích (API-55):** khớp khi một từ của tên chủ đề bắt đầu bằng khoá sở thích (tech → Technology). Khoá
  không trùng tên chủ đề (vd. school với "Education") thì không được ưu tiên.
- **Giới hạn 20–300 từ (Writing) và tối đa 3 huy hiệu hiển thị (BR-22):** giữ CHECK/trigger trong DB, không có
  setting; use case kiểm tra trước để trả 422 rõ ràng thay vì lỗi ràng buộc DB.

## Gamification

- **Leaderboard qua Supabase Realtime (backend xong 22/12/2026):** V34 thêm `leaderboard_refresh`, mỗi lần tính lại ghi một
  dòng. **Còn lại ở mobile:** đăng ký INSERT của bảng này rồi gọi lại `GET /v1/leaderboard`; cần thêm thư viện Supabase
  (mobile chưa có) nên phải chốt trước. Chưa thử với Realtime thật.
- **Nối các nguồn vào gamification (xong 22/12/2026):** social và srs đã gọi `friendsCountChanged`, `wordsMasteredChanged`;
  V29 điền lại bộ đếm cũ. Huy hiệu của dữ liệu cũ được trao ở lần xét kế tiếp.
- **Final Test theo chu kỳ mở khoá (BR-20, ADR 0007 mục 4):** khi làm Final Test: chu kỳ 1 tối đa 3 lượt, mỗi chu kỳ
  sau đúng 1 lượt với `attempt_number = 1`; trượt lượt cuối của chu kỳ thì `status = 'locked'`, ghi lại `locked_at`.
  API Topic / Final Test trả `remaining_attempts` và tiến độ `stars_earned_since_lock`/`final_test.unlock_stars` (x/30).
  Phần mở lượt khi đủ sao đã có ở `AccumulateFinalTestUnlockStarsUseCase`.

- **Báo cáo tiến độ học tập (PELA-RPT-1):** tính năng của bản sau (SRS v4.3.2 mục 1.4). Dữ liệu nguồn đã được lưu; còn thiếu API
  tổng hợp, màn báo cáo và thiết kế Figma (FLOW-19). Mobile đã ẩn thẻ ở màn Hồ sơ, còn giữ route `ProgressReport` (màn tạm).

## Identity / Account

- **OTP xác thực lại, review PR 32 (xong 22/12/2026):** lượt thử được tính trước khi so mã; hết lượt vẫn giữ khoảng chờ gửi lại.
- **Gọi Supabase/SMTP trong transaction, review PR 32:** cần danh sách chỗ cụ thể từ người review (tìm nhanh theo
  `tx.inTransaction` chưa thấy lời gọi nào). Hướng sửa: chuyển lời gọi ra sau commit, có thử lại như `auth_ban_sync`.
- **Ban Supabase khi khoá/xoá (lô G):** `SupabaseAuthPort.setBan` (`PUT /admin/users/{id}` với `ban_duration`)
  mới test bằng mock; cần kiểm trên Supabase dev rằng ban thu hồi refresh token như mong đợi.
- **Bucket `avatars` (riêng tư) chưa tạo trên Supabase:** tạo trên Dashboard như `imports` / `listening-audio`
  trước khi chạy `POST /v1/account/avatar` ở dev (Flyway không quản lý schema storage).
- **Google Sign-In thật chưa cấu hình:** bật provider Google trong Supabase Auth (Client ID web + Android/iOS) và kiểm
  tra `POST /v1/auth/social-login` với ID token thật; hiện chỉ test bằng mock `SupabaseAuthPort`.

## Social (lô E)

- **Lô 5 - backend xong K11–K14:**
  - K11: tài khoản khả dụng = learner `status = 'active'`. Bạn bị đình chỉ/chờ xoá ẩn khỏi danh sách bạn, tìm kiếm, số
    bạn và bảng xếp hạng Bạn bè; quan hệ không bị xoá, mở khoá thì hiện lại. Huỷ kết bạn khi không phải bạn → 204.
  - K12: sai vai trò khi `respond` → 403 `REQUEST_ACTION_NOT_ALLOWED` (trước là 422).
  - K13: chặn luôn 204, kể cả người bị đình chỉ/chờ xoá (vẫn ghi chặn) và id không tồn tại (bỏ qua); chỉ chặn chính
    mình → 422.
  - K14: `REPORT_PENDING` đổi thành `REPORT_ALREADY_OPEN` (backend, openapi, mobile). Gửi lại cùng `reportId` → 200 với
    báo cáo cũ; `reportId` của người khác → 409 `REPORT_ID_CONFLICT`.
  - `/profile/me` chỉ trả số liệu hiển thị; sửa thông tin qua `/account`; `wordsLearned` lấy `user_stats.words_mastered`
    (D-7, AS-14).
- **K34, K35 (16/12/2026) - backend xong:** báo cáo nhận với mọi learner đang tồn tại, cùng một kết quả; leaderboard chỉ xếp
  hạng learner `active`, hạng liền mạch. Admin-web cần hiện `allTimeRank` ở chi tiết learner. Xoá hẳn tài khoản thì báo cáo về
  người đó bị xoá theo (`ON DELETE CASCADE`), không còn dòng để xem lại.
- **Thông báo `friend_accepted` (xong 22/12/2026):** ADR 0009 mục 8.
- **Tìm kiếm người dùng chưa có index:** so khớp bằng `translate()` + `position()` quét bảng `users`. Đủ cho quy mô đồ
  án; nhiều người dùng thì thêm cột chuẩn hoá + index trigram (`pg_trgm`).
- **Danh sách bạn và lời mời chưa phân trang:** trả toàn bộ. Cần khi có giới hạn số bạn hoặc danh sách dài.
- **Bảng xếp hạng Global chưa ẩn người đã chặn nhau:** BR-31 chỉ ghi Friends; nếu muốn ẩn cả Global thì lọc ở
  `LeaderboardService`. Leaderboard nay trả `avatarUrl` dạng URL ký tạm (qua `GetPublicProfilesUseCase`).

## Notification / phản hồi (lô F)

- **Push FCM Android (SI-4, backend xong 22/12/2026):** ADR 0009 mục 7; mới test bằng máy chủ giả. **Còn lại:** tạo project
  Firebase và đặt `FCM_SERVICE_ACCOUNT_PATH`; mobile thêm thư viện FCM, gửi token qua `PUT /devices/{deviceId}` và tự hiện
  thông báo từ tin `data`. Cùng lúc thêm FCM: build thử Android với `google-services.json` thật (mới kiểm bằng tệp giả lập)
  và cho bản release dừng build, báo lỗi rõ khi thiếu tệp; hiện `app.config.js` bỏ qua trong im lặng (review #53).
- **Lô 6 - backend xong K15–K18 (ADR 0009):**
  - K15: công tắc chỉ quyết định push; thông báo sự kiện luôn vào hộp thư. Nhắc học và sắp mất streak chỉ là push,
    chống trùng bằng bảng `reminder_sent` (V26, mỗi loại tối đa 1 lần/ngày local); chưa có thiết bị thì không giữ lượt.
  - K16: nhắc học khi tới `remind_time` và hôm nay chưa học; sắp mất streak từ
    `notification.streak_at_risk_local_time` khi streak > 0, hôm qua có học, hôm nay chưa. Job quét 15 phút một lần.
  - K17: `badge_earned` {badgeId} tạo khi trao huy hiệu. Nối thêm `writing_graded` {submissionId} khi chấm xong.
  - K18: hộp thư chỉ lưu id, trả `actor` (tên, avatar hiện tại); ẩn thông báo từ người chặn nhau, bị khoá, đã xoá
    (không tính vào `total`, `unreadCount`). Push có `actorName` lúc gửi; client dựng câu theo ngôn ngữ của thiết bị.
  - `/settings/help`, `/settings/about` đọc JSON trong `system_setting`; liên kết điều khoản, chính sách và email hỗ trợ
    đang null, cần nội dung thật.
- **RLS:** V26 bật RLS cho `rag_generation_log`, `reauth_token`, `reauth_otp`, `auth_ban_sync` (bị sót ở V10, V23, V24);
  `FlywayMigrationIT` kiểm mọi bảng `public`.
- **`friend_overtake` (xong 22/12/2026):** ADR 0009 mục 9.
- **Mobile - hộp thư:** kiểu `AppNotification` (mock) còn `title`/`body`; khi nối API thì dựng từ `type`, `payload`,
  `actor`.
- **Ảnh chụp trong báo cáo sự cố (UC-31, backend xong 22/12/2026):** `POST /app-reports/screenshot-upload` + `screenshotPath`
  (V35). **Còn lại:** tạo bucket riêng tư `app-report-screenshots` (backend/README.md); mobile chụp và tải ảnh. Ảnh không gắn vào báo cáo
  nào được xoá sau `report.screenshot_unused_days` (7 ngày, V36). Tệp chưa được tải lên → 422 `screenshotPath`: app bỏ ảnh rồi gửi
  lại cùng `reportId`, kể cả khi báo cáo nằm trong hàng đợi đồng bộ.
- **Dọn thông báo cũ (DI-6, xong 22/12/2026):** `NotificationPurgeJob`, 04:00 mỗi ngày.
- **Triển khai backend bằng Docker (22/12/2026):** `backend/Dockerfile`, profile `prod`, hướng dẫn trong backend/README.md.
  Đã chạy thử image với Postgres cục bộ, chưa triển khai thật. **Còn lại:** chọn nơi chạy; job nền chưa thử khi chạy nhiều
  container cùng lúc.
- **Xoá báo cáo đã đóng quá 12 tháng (DI-7, xong 23/12/2026):** `UserReportPurgeJob` 05:00, `AppReportPurgeJob` 05:05. Báo cáo
  sự cố còn ảnh chưa xoá được thì để tới lần sau.
- **Giữ bài Writing 12 tháng (DI-1), chưa chốt:** SRS chỉ ghi giữ 12 tháng, không ghi có xoá sau đó không. Hiện không xoá;
  setting `writing.retention_months` chưa dùng.
- **Job nhắc học quét toàn bộ learner mỗi 15 phút:** theo lô 500; quy mô lớn thì lọc theo giờ local trong SQL.

## Listening

- **Câu căn cứ cho nội dung đã có:** `docs/content/listening/PELA-Listening-Import.csv` và các bài đã nhập chưa có `evidence_line`;
  thêm cột rồi nhập lại, hoặc chọn ở màn sửa bài. Chưa có thì app không tô câu nào.
- **Đổi model TTS (ADR 0005), ngoài R1.0:** sinh lại audio cho clip có `tts_model` cũ. Hướng đã chốt (P15): Admin bấm chạy;
  job theo lô có giới hạn số clip mỗi ngày; giữ audio cũ tới khi audio mới sẵn sàng rồi mới đổi; lỗi thì giữ audio cũ.

## RAG

- **Chạy đo UC-24 trên Supabase dev và chấm đề (PER-3, PER-9):** bài đo đã viết (`RagLatencyTest`,
  `RagGenerationSampleTest`), cần chạy `RagLatencyTest` và `RagGenerationSampleTest` bằng `externalTest` (tốn quota Gemini),
  cho 2 người chấm `generated.csv`, rồi chạy `RagRatingReportTest`. Xem `docs/evaluation/rag/README.md`.
- **Đo lại ngưỡng truy hồi (AS-7) và chốt `rag.retrieval.min_similarity`:** UC-24 đã có hàm dựng truy vấn duy nhất
  (`RagQueryBuilder`) và `queries.csv` đã đổi sang cột `topic,level,interests,expected,note`. Cần chạy
  `RagThresholdCalibrationTest` trên Supabase dev, cả nhóm xem kết quả rồi chốt một con số; nếu đổi thì tạo migration
  mới, description ghi ngày đo và đường dẫn file kết quả. Mốc hiện tại: giữ 0.65. Kết quả đo bằng câu tự do 03/11/2026
  chỉ để tham khảo (`docs/evaluation/results/2026-11-03-content/`).
- **Ngưỡng truy hồi theo level (AS-7):** một ngưỡng chung `rag.retrieval.min_similarity = 0.65` chỉ chặn khoảng 10% truy vấn
  mà kho không có đề sát yêu cầu, vì similarity giảm dần theo trình độ (on_topic trung bình A1 0.787 … C2 0.702, cao hơn hoặc
  ngang off_topic của level thấp hơn). Ước lượng: ngưỡng riêng cho từng level chặn khoảng 60% (A1 ≈ 0.76, A2 ≈ 0.72, B1 ≈ 0.71,
  B2 ≈ 0.68, C1 ≈ 0.65, C2 ≈ 0.66); các số này chỉ là ước lượng trên chính dữ liệu dùng để chọn ngưỡng (xem
  `docs/evaluation/results/2026-11-03-query-builder/NOTE.md`). Việc cần làm: đổi setting thành bản đồ level → ngưỡng (kèm
  migration), sửa `GenerateWritingPromptService` đọc ngưỡng theo level của learner, rồi **đo lại với bộ truy vấn thứ hai**
  (không dùng lại bộ đã dùng để chọn ngưỡng) và chọn ngưỡng có biên an toàn để không chặn nhầm yêu cầu bình thường. Chỉ làm
  sau khi xong các UC chính.
- **Ảnh chụp offline của Home/Roadmap (mobile):** 16 Home và 17 Roadmap lưu ảnh chụp dữ liệu vào `database.localStorage`
  của WatermelonDB theo userId (`createWatermelonSnapshotStore`, khoá `home.snapshot`, `roadmap.snapshot`). Khi làm đồng
  bộ (UC-14, API-17): thay bằng bảng WatermelonDB (`topic`, `lesson`, tiến độ) để Lesson offline đọc chung một nguồn.
- **Worker đồng bộ chung (UC-14, API-17):** Lesson hiện tự gửi lại bài chờ trong `outbox` (`entity_table = lesson_session`)
  khi mở app và khi có mạng trở lại (`useLessonOutboxSync`). Khi làm sync: gom vào worker chung cho mọi loại bản ghi, có
  backoff, giới hạn `retry_count`, và dọn dòng `synced`. Nội dung bài và phiên dở đang ở `database.localStorage`
  (`lesson.content.*`, `lesson.progress.*`, `lesson.result.*`); chuyển sang bảng WatermelonDB cùng lúc.

## Admin (lô G)

- **Đã có (backend):** `/admin/me` PATCH, `/admin/admins`, `/admin/users` (+ suspend/unsuspend/DELETE), `/admin/reports`
  (+ ban/ignore), `/admin/app-reports` (+ resolve/dismiss), `/admin/app-ratings`, `/admin/dashboard`, `/admin/activity-log`,
  `/admin/question-bank` (list/detail/PATCH/retire, retire và sửa nội dung hết hạn cache RAG - BR-25), `/admin/imports/{id}/reprocess`,
  `/cancel`, `/admin/uploads`, nhập `roadmap_csv` (`/admin/imports/{id}/roadmap`, `/roadmap/save`), `/admin/topics` (+ PATCH, publish).
  Migration V20, V21. Job tự mở khoá 15 phút.
- **Lô 2 (10/12/2026) - backend xong C1b–C16, K21, K26, K29:** lọc `from`/`to` theo `admin.dashboard_timezone`, `sort`
  whitelist, `include=counts`; khoá hàng loạt trả `{succeeded, skipped}` (một id thì trả lỗi rõ ràng); email khi khoá;
  ban từ báo cáo trả `{report, user, closedReportIds, authSync}`; lỗi Supabase ban/unban vào `auth_ban_sync`, `AuthBanSyncJob`
  thử lại (backoff tối đa 60 phút), dashboard `pendingAuthSync`; chi tiết learner có `reportsAbout`, `reportsBy`, `activity`
  (20 mục từ `star_event`); app-report có `reporter`, `related`, `screenshot` (URL ký 5 phút), đóng báo cáo thì xoá ảnh,
  `ScreenshotCleanupJob` dọn lại; `/admin/app-ratings` có `trend` 12 điểm; `/admin/uploads` ảnh vào `vocabulary-media`
  (`topicId` bắt buộc, trả `publicUrl`, `expiresAt`); `POST /admin/question-bank` tạo đề Writing thủ công (luật chung
  `WritingPromptRules` = writingImport.ts, test vector chung); embedding lỗi → 503 `EMBEDDING_UNAVAILABLE`. Migration V24.
  - Tự quyết, cần xác nhận: (1) "khoá đơn lẻ" = gửi đúng một id; (2) `sort` learner không có `lessonsCompleted` (cần SQL
    xuyên module); (3) ảnh báo lỗi nằm ở bucket `imports`, learner chưa tải ảnh lên được; (4) ban khi tài khoản đã xoá hẳn
    → tự đóng báo cáo rồi 409 `REPORTED_USER_DELETED`.
  - **Admin-web cần đổi theo:** tên tham số/response ở các dòng "admin-web cần đổi" trong `docs/api-requests.md`.
  - **Cần nhóm làm:** tạo bucket `vocabulary-media` (ADR 0010).
- **Lệch so với yêu cầu admin-web (API-34, 36, 41–49):** xem mục "Đối chiếu lô G" trong `docs/api-requests.md`.
- **Quản lý lộ trình và ánh xạ khảo sát trên Admin web (UC-18, API-32):** tính năng của bản sau (SRS v4.3.2). Backend đã có API;
  Release 1.0 nạp lộ trình bằng `tools/content/import_roadmap.py`. Job `writing_file` xong ở P15 (ADR 0015, V32); V27–V33 chưa chạy trên Supabase dev (kiểm 22/12/2026). Xoá ảnh báo lỗi (DI-7) đã làm ở lô 2.
- **Luồng B (22/12/2026):** API-26, 30, 31, 33, 34, 35, 39, 40 xong backend. Dấu vân tay audio nay gồm cả cấp CEFR (AS-16), nên
  audio nháp của job `preview_ready` tạo trước bản này sẽ báo `out_of_date` và phải sinh lại; bài đã lưu không bị ảnh hưởng.
- **BR-14, sửa đề đồng thời:** `PATCH /admin/question-bank/{id}` và retire khoá dòng, kiểm lại trạng thái / số từ / nội dung theo bản
  đang lưu, nên nội dung và embedding luôn khớp nhau.
- **Lưu job Listening (xong 23/12/2026):** sửa và lưu bản xem trước khoá dòng job; bản xem trước đổi trong lúc lưu → 409
  `IMPORT_PREVIEW_CHANGED`, không lưu gì. Admin-web: màn Listening cần xử lý mã này như màn Writing nếu chưa có.

## Writing (lô H)

- **Đã có:** `GET/POST /practice/writing/drafts`, `PUT /drafts/{id}`, `GET /history` (phân trang, không gồm nháp),
  `POST /vocab-suggestions/{id}/dismiss`. Migration V22 (`writing_submission.updated_at`, `writing.max_drafts`,
  `writing.draft_max_chars`). `GET /submissions` giữ, ghi legacy.
- **Lô 7 (15/12/2026) - backend xong K31, K32, K33 (ADR 0011):**
  - K31: `PUT /drafts/{id}` bắt buộc `baseUpdatedAt`; bản server mới hơn thì ghi đè, giữ bản cũ ở `sync_conflict`
    (`sync.conflict_retention_days`), trả `conflict`. Cùng nội dung thì không ghi. Job dọn bản quá hạn chạy 03:45 mỗi ngày.
  - K32: `DELETE /drafts/{id}`, gọi lại vẫn 204; nháp đã nộp → 409 `DRAFT_ALREADY_SUBMITTED`.
  - K33: `GET /submissions` đánh dấu deprecated; xoá khi mobile chuyển sang `/history` (`ApiWritingRepository.getHistory`).
    `/history` đã có `scoreTrend` và `topIssueCategories` (Writing.History.List).
- **Xoá nháp không kiểm phiên bản:** máy A xoá thì bản máy B vừa sửa cũng mất, không lưu vào `sync_conflict`.
- **Sync (UC-14, P14A):** backend xong 19/12/2026 (V28, ADR 0014). Còn lại:
  - Mobile đã gửi outbox qua `push` và kéo bằng `pull`.
  - Chưa làm: `POST /lessons/{id}/complete` bỏ qua `completedAt`. Trước đó vẫn chỉnh lùi giờ trong 3 ngày được.
  - Cài đặt của người dùng (giao diện, ngôn ngữ, nhắc học…) không có trong hợp đồng sync; đổi khi có mạng qua endpoint riêng.
  - Phiên Challenge do app sinh: `source` (`due_review`, `weak`, `new_vocab`) chưa đối chiếu với thẻ thật đến hạn lúc làm bài.
  - Mốc đồng bộ (K36) theo `deviceId` do client cấp: đổi `deviceId` thì né được, còn chặn 3 ngày (ADR 0014).
  - V28 chưa chạy trên Supabase dev.

## Admin web

- **Tính embedding bù cho đề Writing (`POST /admin/question-bank/embeddings/backfill`):** endpoint đã có trong openapi nhưng
  chưa nối ở admin-web (đợt 2 chỉ làm nhập, danh sách, sửa, ngừng sử dụng). Cần một nút "Tính lại embedding" cho đề chưa có
  vector (lỗi `EMBEDDING_UNAVAILABLE` khi lưu, đề seed `retired` chờ `EmbedMissingPromptsJob`), hiện số đề đã xử lý.

- **Select dùng chung (U8):** thay `<select>` mặc định của trình duyệt (bộ lọc trạng thái ở `DataTableToolbar`, cỡ trang ở
  `Pagination`) bằng một `Select` dùng chung trong `core/ui`, cùng hình thức với `Input` (viền 2, bo 16, màu focus, trạng thái
  lỗi) và dùng bàn phím/đọc màn hình nhất quán. Làm cùng đợt dựng danh sách Tài khoản người học, nơi bộ lọc trạng thái xuất
  hiện đầu tiên.
