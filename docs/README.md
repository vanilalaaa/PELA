# Tài liệu PELA

| Thư mục / file | Nội dung |
|---|---|
| [`srs/`](srs/) | Đặc tả yêu cầu phần mềm (SRS v4.3.2) — nguồn sự thật cao nhất |
| [`architecture/`](architecture/) | Tài liệu thiết kế Clean Architecture |
| [`diagrams/`](diagrams/) | Sơ đồ Mermaid (`*.mmd`): use case, ERD, sequence, … |
| [`api/openapi.yaml`](api/openapi.yaml) | Hợp đồng REST API `/v1` (OpenAPI 3.1) |
| [`decisions/`](decisions/) | Architecture Decision Records (ADR) |
| [`deploy.md`](deploy.md) | Triển khai backend, admin-web, app Android |
| [`email/`](email/) | Mẫu email, ảnh và cách dán vào Supabase |
| [`evaluation/`](evaluation/) | Bộ dữ liệu và kết quả đo AI |
| [`backlog.md`](backlog.md) | Việc đã biết, chưa làm |

## ADR

- [0001 — Chọn Google Gemini](decisions/0001-chon-gemini.md)
- [0002 — RAG chỉ dùng cho Writing](decisions/0002-rag-chi-cho-writing.md)
- [0003 — Offline-first với bảng outbox](decisions/0003-offline-first-outbox.md)
- [0004 — WatermelonDB 0.28.0 trên Android: bật BuildConfig, tạm tắt JSI](decisions/0004-watermelondb-android-buildconfig.md)
- [0005 — Listening sinh audio bằng TTS](decisions/0005-listening-tts.md)
- [0006 — Lưu phiên khôi phục mật khẩu trong bộ nhớ backend](decisions/0006-password-recovery-store.md)
- [0007 — Cách hiểu luật Streak, bộ đếm huy hiệu và mở khoá Final Test](decisions/0007-gamification-interpretations.md)
- [0008 — Lên cấp, xếp lớp khi trượt, Weekly thiếu thẻ ôn, nộp lại phiên, dùng lại từ khi nhập lộ trình](decisions/0008-roadmap-placement-challenge.md)
- [0009 — Hộp thư thông báo và push](decisions/0009-notification-inbox-va-push.md)
- [0010 — Ảnh và audio từ vựng ở bucket công khai `vocabulary-media`](decisions/0010-vocabulary-media-bucket.md)
- [0011 — Đồng bộ nháp Writing và xung đột](decisions/0011-writing-draft-sync.md)
- [0012 — Khoá tài khoản khi đã bị khoá, ban từ báo cáo, tạo đề Writing thủ công](decisions/0012-admin-moderation.md)
- [0013 — Xác thực lại bằng token cho thao tác nhạy cảm của tài khoản](decisions/0013-account-reauth.md)
- [0014 — Hợp đồng đồng bộ push/pull](decisions/0014-sync-push-pull.md)
- [0015 — Nhập tệp đề Writing](decisions/0015-writing-file-import.md)
- [0016 — Mã khôi phục mật khẩu do backend gửi](decisions/0016-email-do-backend-gui.md)


## Thứ tự ưu tiên khi mâu thuẫn

SRS > tài liệu kiến trúc > OpenAPI > code hiện có. Gặp mâu thuẫn thì nêu ra để nhóm quyết định, không tự chọn.
