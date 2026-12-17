# 0011 — Đồng bộ nháp Writing và xung đột

- Trạng thái: Đã chấp nhận (07/12/2026)
- Liên quan: Writing.Draft.Save, Offline.Local.Store, Offline.Sync.Conflict, DI-4, BR-29

## Bối cảnh

Mobile R1.0 để nháp chỉ ở máy. SRS yêu cầu lưu nháp "kể cả offline", và ví dụ xung đột hai thiết bị của
Offline.Sync.Conflict chính là nháp.

## Quyết định

1. Nháp đồng bộ lên server. Mobile đẩy nháp qua `outbox`, id do app sinh.
2. Ghi đè theo thời điểm server nhận (LWW theo giờ server). Client gửi `baseUpdatedAt` (phiên bản nó đã thấy); bản trên
   server mới hơn base thì vẫn ghi đè, nhưng lưu bản cũ vào `sync_conflict` 30 ngày (DI-4) và trả `conflict = true`.
3. Có `DELETE /practice/writing/drafts/{id}`. Nộp bài từ một nháp thì nháp đó thành bài nộp, không để lại bản nháp.
4. `GET /practice/writing/submissions` đánh dấu deprecated; xoá trước khi phát hành, sau khi mobile chuyển sang
   `/history`.
