# 0014 — Hợp đồng đồng bộ push/pull

- Trạng thái: Đã chấp nhận hướng (10/12/2026, API-17); chi tiết hợp đồng viết ở lô 7, backend xong 19/12/2026 (P14A, V28), mobile chưa chuyển
- Liên quan: UC-14, BR-13, BR-23, PER-5, ROB-3, DI-2, DI-4, ADR 0003, ADR 0011

## Bối cảnh

SRS A.6 và tài liệu kiến trúc mục 6.4 mô tả `POST /sync/push` và `GET /sync/pull`, chưa đủ chi tiết để mobile và backend
làm song song. Hợp đồng nằm ở `docs/api/openapi.yaml` (tag `sync`).

## Quyết định

1. `push` chỉ định tuyến từng bản ghi tới use case của endpoint có sẵn: cùng luật, cùng mã lỗi, cùng tính idempotent. Mỗi
   bản ghi một transaction, xử lý theo thứ tự.
2. Chống trùng bằng id nghiệp vụ trong payload (`sessionId`, `draftId`, `reportId`); `id` của dòng outbox chỉ để khớp kết quả.
3. Sáu loại bản ghi: `lesson_answers`, `challenge_answers`, `listening_answers`, `writing_draft`, `writing_draft_delete`,
   `app_report`. Nộp Writing để chấm, Final Test, Placement, Level-up cần mạng (Offline.OnlineOnly) nên không có.
4. `pull` dùng con trỏ do server cấp, có phân trang và cờ `reset`. Giữ ba mảng `created`, `updated`, `deleted` của SRS A.6.

## Khác với ví dụ ở tài liệu kiến trúc mục 6.4

- Tên trường camelCase như mọi API khác; `since=<cursor>` thay `last_pulled_at` (API-17): mốc thời gian có thể bỏ sót bản ghi
  của transaction commit muộn.
- Thêm trạng thái `conflict` (API-17, K31): đã ghi, và giữ bản cũ. Client xoá khỏi outbox như `accepted`.
- `error.retryable` phân biệt lỗi tạm thời với lỗi phải báo cho người học.

## Challenge làm offline (chốt 16/12/2026)

K36 - thời hạn và streak:

- Nhận khi `received_at - 3 ngày ≤ completed_at ≤ received_at + 5 phút` (`sync.offline_max_age_days`,
  `sync.clock_skew_minutes`). Ngày của phiên tính theo `completed_at`, giờ địa phương của learner; được tính streak.
- Mốc đồng bộ cuối của thiết bị: outbox luôn gửi hết bản ghi chờ, nên phiên có `completed_at` trước mốc mà giờ mới gửi là bất
  thường. Vẫn chấm, cập nhật SM-2, cộng sao, nhưng không nối streak; lý do ghi vào `sync_log`. Luật này chặn việc
  chỉnh lùi giờ trên app bình thường, không chặn được client bị sửa (xem giới hạn bên dưới).
- Quá 3 ngày → `OFFLINE_SESSION_EXPIRED`, app báo người học và xoá khỏi outbox.
- Phiên thứ hai cùng ngày → `duplicate` (BR-5).
- Sao đến muộn sang tuần mới: ADR 0007 mục 5.

Chi tiết thêm để luật mốc đồng bộ không phạt nhầm:

- Outbox quá 50 bản ghi được gửi nhiều lô; lô đầu thành công không có nghĩa là đã gửi hết. Vì vậy push có `hasMore`, và chỉ lần
  push `success` với `hasMore = false` mới tạo mốc.
- Push rỗng được phép và là bước đầu của mọi lần đồng bộ. Nếu không, thiết bị không có gì để gửi sẽ không bao giờ có mốc.
- So với mốc cũng cho lệch 5 phút như khi so với `received_at`.
- Giới hạn còn lại: mốc gắn với `deviceId` do client cấp. Thiết bị chưa từng đồng bộ (mới cài lại) hoặc client cố ý đổi
  `deviceId` thì không có mốc, khi đó chỉnh lùi giờ trong 3 ngày vẫn nối được streak. Chấp nhận ở R1.0.
- Phiên do app sinh: seed và id là công thức chung với client nên không chứng minh được phiên là thật. Server kiểm thêm cỡ bài,
  từ lặp và vị trí câu theo luật của `composeChallenge`, để không gửi bài một câu lấy trọn sao. Dùng khoảng cỡ bài của setting
  thay vì đúng cỡ hiện tại, vì learner có thể đổi mục tiêu phút học sau khi làm bài.

K37 - cấu hình: `pull` trả `config { version, values }` theo whitelist (số câu Daily, Weekly và số từ tối thiểu của Weekly, tham
số SM-2, bảng sao, `generatorVersion`), chỉ khi version đổi. App có sẵn giá trị mặc định. Cấu hình phía app chỉ để sinh đề và
hiển thị tạm, server vẫn chấm lại từ đáp án thô (BR-23).

Bổ sung 25/12/2026 (API-88): whitelist thêm `weakErrorCount` (`srs.weak_error_count`, để xếp thẻ yếu đúng SM2.DueList) và
`dailyGoalMinutes` của learner (để Daily, Weekly offline dài đúng bằng bài online). Version tính cả mục tiêu này nên learner đổi mục
tiêu thì lần kéo sau nhận config mới.

## Áp dụng K36 cho Lesson (chốt 16/12/2026)

Lesson cũng tính streak và nhận `completedAt` từ máy, nên theo cùng luật giờ.

- Hạn 3 ngày đã chạy ở `POST /lessons/{lessonId}/complete` (422 `OFFLINE_SESSION_EXPIRED`). Phiên server đã nhận thì gửi lại vẫn
  trả kết quả cũ. Giờ ở tương lai vẫn quy về giờ server như trước.
- Nộp ngay khi có mạng thì app gửi `completedAt = null` để server dùng giờ của mình; máy sai giờ vì vậy không bị từ chối.
- Mobile bỏ bài quá hạn khỏi outbox và báo người học.
- Mốc đồng bộ cuối cần `sync_log`, nên làm cùng `POST /sync/push`. Đến lúc đó vẫn chỉnh lùi giờ trong phạm vi 3 ngày được. Khi sync
  chạy, `POST /lessons/{lessonId}/complete` chỉ còn nhận bài làm online (bỏ qua `completedAt`), nếu không sẽ né được mốc.
- Bài nghe dùng giờ server nên không bị, nhưng bài nghe làm offline sẽ tính vào ngày đồng bộ.

## Cách làm ở backend (19/12/2026)

- Mốc thay đổi: mỗi bảng offline có cột `sync_xid` (id transaction ghi lần cuối, do trigger đặt). Cursor giữ
  `pg_snapshot_xmin` chụp ở trang đầu, lần sau lấy các dòng có `sync_xid` từ mốc đó, nên không sót transaction commit muộn.
  Một dòng có thể được gửi lại; client ghi đè theo `id`.
- Server không phân biệt mới với sửa: mọi dòng nằm trong `updated`, `created` luôn rỗng.
- `deleted` gồm dòng ra khỏi phạm vi (ngừng phát hành, nháp đã nộp) và dòng xoá hẳn (bảng `sync_tombstone`, trigger ghi).
- Đổi cấp độ cũng trả `reset = true` vì phạm vi nội dung đổi.
- Mỗi module tự cung cấp bảng của mình qua `SyncTablePort`; module sync chỉ gộp, không đọc bảng của module khác.
- Bài của ngày trước tới sau bài của ngày sau thì dựng lại chuỗi ngày học từ `streak_day`, không bao giờ làm giảm streak.
- `POST /lessons/{lessonId}/complete` **vẫn nhận `completedAt`** cho tới khi mobile chuyển sang push; bỏ ngay thì bài làm offline
  của bản mobile hiện tại sẽ tính sai ngày. Trong thời gian này vẫn né được mốc đồng bộ qua endpoint đó.
- Job 03:50 mỗi ngày dọn `sync_log` (90 ngày) và `sync_tombstone`.

## Hệ quả

- V28 thêm setting `sync.clock_skew_minutes` = 5, `sync.tombstone_retention_days` = 90 và cột ở `sync_log`: đã gửi hết outbox
  hay chưa, lý do không nối streak (id phiên, mốc so sánh).
- Mobile: outbox có `entity_table` + `operation`, cần ánh xạ sang `kind`; `writing_draft` cần thêm `base_updated_at`,
  `prompt_source`, `rag_cache_id` (tăng version schema WatermelonDB).
