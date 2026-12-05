# Backlog

Việc đã biết phải làm nhưng chưa tới lượt. Khi bắt đầu một mục, ghi mã UC/BR liên quan vào PR và xoá mục khỏi đây.

## Cần chốt - tổng hợp lô A–H (05/12/2026)

Cột "Contract": đã có trong `openapi.yaml` + `schema.d.ts` hay chưa. Chi tiết từng lô ở các mục bên dưới.

### Lệch giữa backend lô G và yêu cầu admin-web (chọn bên nào đổi)

| # | Điểm | Backend hiện tại | Admin-web yêu cầu | Contract |
|---|---|---|---|---|
| C1 | Phân trang, sắp xếp (mọi danh sách admin) | `page`, `limit`; không `sort` | `page`, `pageSize`, `sort=field:dir` | có theo backend; chưa có `pageSize`, `sort` |
| C2 | `counts {open, closed}` ở `/admin/reports`, `/admin/app-reports` | không có | có | chưa có |
| C3 | `/admin/uploads` (API-34) | `{purpose, filename, contentType, bytes}` → `{bucket, path, uploadUrl}` | `{fileName, contentType, size, purpose}` → `{uploadUrl, objectPath, expiresAt}`; `.doc`? | có theo backend; chưa có `objectPath`, `expiresAt` |
| C4 | Tạo job `writing_file` từ `objectPath` (API-34/35) | `/admin/imports` chỉ multipart, kind `listening_csv`, `roadmap_csv` | JSON `{kind: writing_file, objectPath, fileName}` | chưa có |
| C5 | Kho đề Writing (API-36) | dòng `{itemId, skill, title, taskType, questionCount…}`; lỗi embedding 500 | dòng có `text, questionType, minWords, maxWords`; chi tiết có `scoringNote`; lỗi 503 `EMBEDDING_UNAVAILABLE` | có theo backend; chưa có `scoringNote`, 503 |
| C6 | Tạo đề Writing thủ công `POST /admin/question-bank` (API-37) | không có | có (chỉ mock) | chưa có |
| C7 | Danh sách learner (API-41) | dòng lồng `{user, lessonsCompleted}` | dòng phẳng + `deletionScheduledAt`; phản hồi có `deletionGraceDays` | có theo backend; chưa có 2 trường kia |
| C8 | Chi tiết learner (API-42) | `starTotal, currentStreak, …, reports[]` (≤ 20, report về họ) | `progress{}`, `activity[]`, `reportsAbout`, `reportsBy` (≤ 10 + tổng), `nativeLanguage` | có theo backend; chưa có `activity`, `reportsBy` |
| C9 | Id là Admin ở chi tiết / khoá / xoá | 403 `TARGET_IS_ADMIN` | 404 `USER_NOT_FOUND` (không lộ Admin) | có theo backend |
| C10 | Khoá hàng loạt (API-43) | tất cả hoặc không; `days`/`permanent`; `reason` ≤ 500; trả `items[]` | bỏ qua id không hợp lệ; `days = null` là vĩnh viễn; `reason` ≤ 255 (`REASON_REQUIRED`/`REASON_TOO_LONG`); trả `{suspended, suspendedUntil}` | có theo backend |
| C11 | Email khi khoá (API-43) | không gửi | gửi email | không thuộc contract |
| C12 | Xoá tài khoản đã chờ xoá (API-44) | 409 `ACCOUNT_NOT_DELETABLE` | 409 `ACCOUNT_PENDING_DELETION` | có theo backend |
| C13 | Report người dùng (API-45–47) | chưa lọc `reason`, `from`, `to`; `target` thiếu `suspendedUntil`; ban trả cả report | có lọc; ban trả `{suspendedUntil, closedReports}`; 409 `ACCOUNT_ALREADY_SUSPENDED` | có theo backend; chưa có lọc và mã 409 |
| C14 | Báo lỗi app (API-48–49) | chưa lọc `category`, `source`; thiếu `reporter`, `related`, `screenshot` | có | có theo backend; chưa có các trường kia |

### Quyết định backend tự chọn, cần xác nhận

| # | Lô | Điểm | Contract |
|---|---|---|---|
| D1 | C | Final Test mở khi xong mọi Lesson; Lesson mở tuần tự; đạt Topic cuối cấp tự lên cấp; Final Test không tăng `error_count`; Lesson chưa có tên | có |
| D2 | C | Placement trượt vẫn đánh dấu các cấp thấp hơn hoàn thành | có |
| D3 | C | Lưu đáp án giữa chừng cho bài thi online | chưa có (`PUT …/answers`) |
| D4 | D | 409 `WEEKLY_TODAY` / `WEEKLY_NOT_TODAY`; 409 `NO_REVIEW_VOCABULARY`; cỡ nhỏ nhất khi chưa có hồ sơ; nộp lại → 409 `ALREADY_COMPLETED` | có |
| D5 | E | Chỉ learner `active` tồn tại; huỷ lời mời bằng `respond action=cancel`; huỷ kết bạn không phải bạn → 204; chặn/báo cáo được người đã chặn mình; `/profile/me` chỉ hiển thị; gửi lại `reportId` → 200 | có |
| D6 | E | Thông báo `friend_accepted`; phân trang danh sách bạn | chưa có |
| D7 | F | Công tắc tắt cả in-app lẫn push; giờ nhắc, 21:00 streak, 1 lần/ngày; huy hiệu theo công tắc tổng; thông báo chỉ chứa id | có |
| D8 | F | Nội dung help/about thật (điều khoản, chính sách, email) | có (dữ liệu trống) |
| D9 | F | Ảnh chụp trong báo lỗi (UC-31) | chưa có |
| D10 | G | Khoá/xoá qua ban Supabase, lỗi chỉ ghi log | có |
| D11 | G | Mẫu CSV lộ trình (mỗi dòng một từ, `topic_order` tuỳ chọn, URL http(s), từ trùng chỉ cảnh báo) | có |
| D12 | G | Topic phát hành sửa cả từ loại; Topic nháp không thêm/xoá từ; xoá Topic nháp | có; chưa có xoá Topic |
| D13 | G | Preview/lưu lộ trình ở `/imports/{id}/roadmap`, `/roadmap/save` (Bảng 6.13 chỉ có `/preview`, `/save`) | có |
| D14 | G | Kho đề xem theo `skill`; bài nghe sửa qua `/admin/listening/clips` | có |
| D15 | G | Ảnh từ vựng upload vào bucket riêng tư `imports`, learner chưa xem được | có (cần chốt bucket) |
| D16 | G | Cooldown đổi tên Admin; avatar Admin qua `/account/avatar` | có |
| D17 | G | Xu hướng đánh giá theo thời gian (dashboard); hoạt động học gần đây (chi tiết learner) | chưa có |
| D18 | G | Ánh xạ khảo sát (API-32) | chưa có |
| D19 | G | Danh sách job nhập `GET /admin/imports` (API-31) | chưa có |
| D20 | G | Danh sách giọng TTS và giới hạn cấu hình (API-30) | chưa có |
| D21 | H | Nháp có đồng bộ lên server không (mobile đang chỉ local) | có (server) |
| D22 | H | Sửa nháp ghi đè, không kiểm phiên bản; POST trùng id trả bản cũ; xoá nháp | có; chưa có xoá nháp |
| D23 | H | `GET /submissions` giữ, ghi legacy; `/history` không gồm nháp | có |

### Endpoint learner còn thiếu contract (từ `docs/api-requests.md`)

- API-17 đồng bộ outbox (`/sync`): chưa có.
- API-25 `POST /me/password/verify`: chưa có (đã có `/account/change-password`, `/account/change-email`).
- Tài khoản chỉ đăng nhập Google: cách xác nhận khi đổi email/mật khẩu/xoá: chưa chốt, chưa có.

## Roadmap / Final Test / Placement (P11–P15)

- **Lưu đáp án giữa chừng cho bài thi online (Placement, Level-Up, Final Test):** start đã trả lại lượt `in_progress`
  còn hạn (`resumed = true`), quá hạn thì đóng `expired` và chấm. Chưa có endpoint lưu đáp án giữa chừng nên làm tiếp
  chỉ trả lại bộ câu, không trả đáp án đã chọn; nếu cần thì thêm `PUT .../{attemptId}/answers` ghi vào `answer_log`.
- **Placement: xếp cấp khi trượt cũng đánh dấu các cấp thấp hơn là completed** (`LevelProgressUseCase.placeAt`). SRS chỉ
  nói rõ cho trường hợp đạt (BR-19); chốt lại nếu muốn trượt thì chỉ mở cấp được xếp.
- **Luật ánh xạ khảo sát mặc định (V16) theo trình độ tự đánh giá:** chưa có trang Admin sửa `survey_level_rule`
  (Admin.Roadmap.SurveyMapping); hiện chỉ sửa bằng SQL.
- **Đồng bộ Challenge làm offline (UC-21 A1, BR-23):** app sinh phiên offline bằng `composeChallenge` + `generateItems`
  với seed = fnv1a32("{userId}:{date}:{type}") và session_id = `deterministicQuestionId(seed, 0)`. Server hiện chỉ chấm
  phiên do chính server sinh (`POST /challenge/{id}/complete`); nhận phiên sinh trên máy (kiểm tra payload bằng
  `isPayloadConsistentWithVocab`) thuộc module sync (UC-14). Nhiễu của app offline phải lấy từ cùng kho từ cấp hiện tại
  thì mới ra đúng bộ câu như server.
- **Lô D - các điểm tự quyết, cần chốt:** (1) Chủ nhật `GET /challenge/daily` trả 409 `WEEKLY_TODAY`, ngày khác
  `GET /challenge/weekly` trả 409 `WEEKLY_NOT_TODAY`; (2) Weekly không có thẻ trong review pool (tài khoản mới) → 409
  `NO_REVIEW_VOCABULARY`, không bù từ mới (theo mô tả setting V13); (3) chưa có hồ sơ thời gian học thì dùng cỡ nhỏ nhất;
  (4) nộp lại phiên đã nộp → 409 `ALREADY_COMPLETED` kèm kết quả (theo phụ lục B.5), không idempotent 200.
- **Lô C - các điểm tự quyết, cần chốt:** (1) Final Test chỉ mở khi mọi Lesson của Topic đã hoàn thành
  (`LESSONS_INCOMPLETE`); (2) Lesson trong Topic mở tuần tự; (3) đạt Final Test của Topic cuối cấp thì tự lên cấp kế
  (`users.cefr_level`, `level_progress`) theo Roadmap.Structure.Sequence; (4) Final Test không tăng error_count, chỉ
  Lesson tăng (BR-21); (5) bảng `lesson` chưa có tên bài - API trả `lessonOrder`, app tự hiển thị "Bài n".
- **Home summary chưa có tiến độ kỹ năng Listening/Writing (SRS 4.2.3, API-23):** đã có trạng thái Challenge (lô D);
  công thức `skills` theo SRS 4.2.3 cần dữ liệu Listening/Writing theo cấp, chưa làm.
- **Giới hạn 20–300 từ (Writing) và tối đa 3 huy hiệu hiển thị (BR-22):** giữ CHECK/trigger trong DB, không có
  setting; use case kiểm tra trước để trả 422 rõ ràng thay vì lỗi ràng buộc DB.

## Gamification

- **Leaderboard qua Supabase Realtime (UC-12 bước 3, Leaderboard.Refresh.Realtime):** hiện client đọc
  `GET /v1/leaderboard` (bảng `leaderboard_entry` tính lại theo `leaderboard.recompute_minutes`). Cần bật publication
  Realtime cho `leaderboard_entry` (RLS đã có policy đọc công khai) và cho mobile subscribe để cập nhật không cần kéo lại.
- **Nối các nguồn còn thiếu vào gamification:** challenge (Daily/Weekly), Lesson, Final Test đạt
  (`RecordAchievementUseCase.finalTestPassed`), social (`friendsCountChanged` khi chấp nhận/huỷ kết bạn, chặn) và srs
  (`wordsMasteredChanged`, AS-14) phải gọi port/in của gamification khi các module đó được làm.
- **Final Test theo chu kỳ mở khoá (BR-20, ADR 0007 mục 4):** khi làm Final Test: chu kỳ 1 tối đa 3 lượt, mỗi chu kỳ
  sau đúng 1 lượt với `attempt_number = 1`; trượt lượt cuối của chu kỳ thì `status = 'locked'`, ghi lại `locked_at`.
  API Topic / Final Test trả `remaining_attempts` và tiến độ `stars_earned_since_lock`/`final_test.unlock_stars` (x/30).
  Phần mở lượt khi đủ sao đã có ở `AccumulateFinalTestUnlockStarsUseCase`.

## Identity / Account

- **Ban Supabase khi khoá/xoá (lô G):** `SupabaseAuthPort.setBan` (`PUT /admin/users/{id}` với `ban_duration`)
  mới test bằng mock; cần kiểm trên Supabase dev rằng ban thu hồi refresh token như mong đợi.
- **Bucket `avatars` (riêng tư) chưa tạo trên Supabase:** tạo trên Dashboard như `imports` / `listening-audio`
  trước khi chạy `POST /v1/account/avatar` ở dev (Flyway không quản lý schema storage).
- **Google Sign-In thật chưa cấu hình:** bật provider Google trong Supabase Auth (Client ID web + Android/iOS) và kiểm
  tra `POST /v1/auth/social-login` với ID token thật; hiện chỉ test bằng mock `SupabaseAuthPort`.
- **Tài khoản chỉ đăng nhập Google không có mật khẩu:** đổi email / đổi mật khẩu / xoá tài khoản đều cần nhập lại
  mật khẩu (UC-04, BR-33) nên các tài khoản này hiện không làm được. Cần chốt cách xác nhận khác (vd đăng nhập lại
  Google để lấy ID token mới) trước khi làm.

## Social (lô E)

- **Lô E - các điểm tự quyết, cần chốt:** (1) Tài khoản "khả dụng" = learner `status = 'active'`; chưa xác minh, đình
  chỉ, chờ xoá đều trả 404 `USER_NOT_FOUND` như có quan hệ chặn. (2) Huỷ lời mời đã gửi dùng `respond` với
  `action = cancel` (không thêm endpoint). (3) Huỷ kết bạn khi không phải bạn trả 204. (4) Chặn và báo cáo được cả người
  đã chặn mình. (5) `/profile/me` chỉ trả số liệu hiển thị; sửa thông tin vẫn qua `/account`; `wordsLearned` lấy
  `user_stats.words_mastered` (D-7: "thuộc" = thẻ review/mastered, khớp AS-14). (6) Gửi lại báo cáo cùng `reportId`
  trả 200 với báo cáo cũ; `reportId` của người khác trả 409 `REPORT_ID_CONFLICT`.
- **Thông báo `friend_accepted`:** chưa tạo (lô F chỉ nối `friend_request`; cài đặt không có công tắc riêng).
- **Tìm kiếm người dùng chưa có index:** so khớp bằng `translate()` + `position()` quét bảng `users`. Đủ cho quy mô đồ
  án; nhiều người dùng thì thêm cột chuẩn hoá + index trigram (`pg_trgm`).
- **Danh sách bạn và lời mời chưa phân trang:** trả toàn bộ. Cần khi có giới hạn số bạn hoặc danh sách dài.
- **Bảng xếp hạng Global chưa ẩn người đã chặn nhau:** BR-31 chỉ ghi Friends; nếu muốn ẩn cả Global thì lọc ở
  `LeaderboardService`. Leaderboard nay trả `avatarUrl` dạng URL ký tạm (qua `GetPublicProfilesUseCase`).

## Notification / phản hồi (lô F)

- **Adapter FCM/APNs thật (SI-4):** hiện `LoggingPushAdapter` chỉ ghi loại + số thiết bị. Cần bạn đồng ý cấu hình
  Firebase (service account chỉ ở backend) trước khi làm. Khi làm cần thêm tiêu đề/nội dung push theo ngôn ngữ của
  learner (hiện payload chỉ có `type`, `notificationId`) và xoá token FCM trả lỗi "unregistered".
- **Lô F - các điểm tự quyết, cần chốt:** (1) Tắt công tắc tổng hoặc công tắc loại thì không tạo cả thông báo trong
  app lẫn push. (2) Nhắc học gửi khi đã tới `remind_time` và hôm nay chưa học; nhắc "sắp mất streak" từ
  `notification.streak_at_risk_local_time` (21:00) khi có streak, chưa học hôm nay và hôm qua có học. Mỗi loại tối đa 1
  lần/ngày local (khoá `dedupe_key`, V19). Job quét 15 phút một lần nên trễ tối đa ~15 phút. (3) Huy hiệu
  (`badge_earned`) chỉ theo công tắc tổng. (4) Thông báo chỉ chứa id, không có tên; client tự lấy hồ sơ.
  (5) `/settings/help`, `/settings/about` đọc JSON trong `system_setting`; liên kết điều khoản/chính sách/email hỗ
  trợ đang null - cần nội dung thật.
- **Chưa nối các nguồn thông báo khác:** `writing_graded` (mục Writing), `badge_earned`, `friend_overtake` (bảng xếp hạng). Dùng `NotifyUseCase`.
- **Ảnh chụp trong báo cáo sự cố (UC-31, `app_report.screenshot_path`):** chưa hỗ trợ tải ảnh. Cần signed upload URL
  vào bucket riêng tư và xoá khi đóng báo cáo (DI-7).
- **Dọn thông báo cũ (giữ 90 ngày):** chưa có job xoá.
- **Job nhắc học quét toàn bộ learner mỗi 15 phút:** theo lô 500; quy mô lớn thì lọc theo giờ local trong SQL.

## Writing

- **Thông báo `writing_graded` (CI-2):** khi chấm xong, tạo thông báo trong app / push. Chờ module notification
  (gamification đã nhận sự kiện chấm qua `GamificationWritingGradedEventAdapter`).

## Listening

- **Dọn WAV tạm trong Storage:** xoá WAV tạm trong `imports/jobs/*` và `imports/clips/*` sau khi lưu. Hai bucket riêng
  tư `imports` và `listening-audio` đã được tạo trên Supabase (17/11/2026; Flyway không quản lý schema storage).
- **Đổi model TTS (ADR 0005):** job sinh lại audio cho clip có `tts_model` cũ.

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
- **Lô G - điểm tự quyết, cần chốt:** (1) Khoá/xoá do Admin: chặn ở backend + cấm phiên Supabase bằng `ban_duration`
  (vĩnh viễn = 876000h); lỗi gọi Supabase chỉ ghi log. (2) Không gửi email khi khoá (API-43 yêu cầu). (3) Mẫu CSV lộ trình
  (`templates/roadmap-import-template.csv`): mỗi dòng một từ, `topic_order` tuỳ chọn, URL ảnh/audio phải là http(s); từ trùng
  từ đã có cùng trình độ chỉ cảnh báo và tạo bản ghi vocabulary mới. (4) Topic đã phát hành: sửa được cả `part_of_speech`;
  Topic nháp không thêm/xoá từ, muốn đổi cấu trúc thì nhập lại; chưa có xoá Topic nháp. (5) Kho đề xem từng kỹ năng
  (`skill`), bài nghe là một mục, sửa bài nghe qua `/admin/listening/clips`. (6) `/admin/uploads` ghi vào bucket riêng tư
  `imports`; ảnh từ vựng tải lên đó chưa phát được cho learner (cần bucket công khai hoặc URL ký). (7) Preview/lưu lộ trình
  dùng đường dẫn riêng `/imports/{id}/roadmap` thay vì `/preview`, `/save` của Listening. (8) Đổi tên Admin chưa có cooldown;
  ảnh đại diện Admin dùng `/account/avatar`. (9) Dashboard chưa có xu hướng đánh giá theo thời gian; chi tiết learner chưa
  có hoạt động học gần đây.
- **Lệch so với yêu cầu admin-web (API-34, 36, 41–49):** xem mục "Đối chiếu lô G" trong `docs/api-requests.md`.
- **Ánh xạ khảo sát (UC-18 bước 4, API-32), job `writing_file` (P15), xoá ảnh báo lỗi (DI-7):** chưa làm.

## Writing (lô H)

- **Đã có:** `GET/POST /practice/writing/drafts`, `PUT /drafts/{id}`, `GET /history` (phân trang, không gồm nháp),
  `POST /vocab-suggestions/{id}/dismiss`. Migration V22 (`writing_submission.updated_at`, `writing.max_drafts`,
  `writing.draft_max_chars`). `GET /submissions` giữ, ghi legacy.
- **Cần chốt:** (1) Mobile đang để nháp chỉ ở local (schema.ts, R1.0); nháp server có thì có đồng bộ không. (2) Sửa nháp
  ghi đè (last-write-wins), không kiểm phiên bản. (3) Chưa có xoá nháp. (4) POST nháp trùng id trả bản cũ, không ghi đè.

## Admin web

- **Tính embedding bù cho đề Writing (`POST /admin/question-bank/embeddings/backfill`):** endpoint đã có trong openapi nhưng
  chưa nối ở admin-web (đợt 2 chỉ làm nhập, danh sách, sửa, ngừng sử dụng). Cần một nút "Tính lại embedding" cho đề chưa có
  vector (lỗi `EMBEDDING_UNAVAILABLE` khi lưu, đề seed `retired` chờ `EmbedMissingPromptsJob`), hiện số đề đã xử lý.

- **Select dùng chung (U8):** thay `<select>` mặc định của trình duyệt (bộ lọc trạng thái ở `DataTableToolbar`, cỡ trang ở
  `Pagination`) bằng một `Select` dùng chung trong `core/ui`, cùng hình thức với `Input` (viền 2, bo 16, màu focus, trạng thái
  lỗi) và dùng bàn phím/đọc màn hình nhất quán. Làm cùng đợt dựng danh sách Tài khoản người học, nơi bộ lọc trạng thái xuất
  hiện đầu tiên.
