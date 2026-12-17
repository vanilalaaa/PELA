# 0010 — Ảnh và audio từ vựng ở bucket công khai `vocabulary-media`

- Trạng thái: Đã chấp nhận (07/12/2026)
- Liên quan: SEC-7, Offline.Prefetch, UC-18

## Bối cảnh

Lô G ghi ảnh Admin tải lên vào bucket riêng tư `imports`; learner không xem được, và URL ký sẽ hết hạn trong khi app
cần tải trước để học offline.

## Quyết định

- Bucket `vocabulary-media`: đọc công khai, chỉ backend ghi (service role). Đường dẫn `{topicId}/{uuid}.{ext}`.
- SEC-7 (tệp riêng tư, URL ký) chỉ áp dụng cho tệp nhập (`imports`) và ảnh báo lỗi; ảnh từ vựng là nội dung học công
  khai.
- Nhóm tự tạo bucket trên Supabase; các bước ghi ở `backend/README.md`.
