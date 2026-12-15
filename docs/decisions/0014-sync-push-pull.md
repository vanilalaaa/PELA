# 0014 — Hợp đồng đồng bộ push/pull

- Trạng thái: Đã chấp nhận hướng (10/12/2026, API-17); chi tiết hợp đồng viết ở lô 7, backend chưa làm (P14A)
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

## Cần chốt trước khi viết code

- Phiên Challenge làm offline được nộp muộn tối đa bao nhiêu ngày, và có tính streak cho ngày đã làm không. Giờ thiết bị sửa
  được, nên nhận không giới hạn sẽ cho phép dựng lại streak cũ.
- App sinh Challenge offline cần `challenge.*.size_by_minutes` và các ngưỡng `srs.*`; hợp đồng chưa có chỗ trả cấu hình này.

## Hệ quả

- Backend cần mốc thay đổi cho các bảng chưa có `updated_at` (`lesson`, `lesson_vocab`, `vocabulary`, `lesson_progress`,
  `topic_progress`, `listening_clip`, `streak`) và tombstone cho dòng bị xoá hẳn (nháp, Topic nháp): một migration riêng.
- Mobile: outbox có `entity_table` + `operation`, cần ánh xạ sang `kind`; `writing_draft` cần thêm `base_updated_at`,
  `prompt_source`, `rag_cache_id` (tăng version schema WatermelonDB).
