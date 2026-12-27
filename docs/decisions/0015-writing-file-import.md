# 0015 — Nhập tệp đề Writing: định dạng tệp và cách trích đề

- Trạng thái: Đã chấp nhận (21/12/2026, P15)
- Liên quan: UC-19, API-34, API-35, BR-7, BR-14, BR-15, MNT-3, MNT-4, Admin.QuestionBank.Duplicates, ADR 0005

## Bối cảnh

SRS (UC-19) cho Admin nhập tệp đề Writing dạng PDF, DOCX, DOC hoặc TXT; AI trích từng đề thành thẻ để Admin xem, sửa rồi lưu.
Đọc `.doc` (định dạng nhị phân OLE2 của Word 97–2003) cần thư viện lớn (Apache POI) hoặc dịch vụ chuyển đổi. Dự án
không thêm thư viện lớn khi chưa thật cần (AGENTS §11).

## Quyết định

1. **Làm rõ SRS: không nhận `.doc`.** Nhận PDF, DOCX, TXT. Gặp `.doc`, trả 422 `UNSUPPORTED_FILE_TYPE` kèm gợi ý
   "lưu lại thành .docx hoặc .pdf". Chặn từ khi xin URL tải lên, và kiểm lại khi tạo job.
2. **Kiểm kiểu tệp theo magic bytes**, không theo đuôi hay MIME client gửi (`%PDF-`, `PK\3\4` có `word/document.xml`,
   `D0 CF 11 E0` = `.doc`; còn lại phải là UTF-8 hợp lệ không có byte NUL mới coi là TXT). Dung lượng tối đa `import.max_file_mb`
   (mặc định 5 MB).
3. **Đọc nội dung:**
   - PDF: gửi thẳng cho Gemini dạng `inlineData` (không trích chữ ở server).
   - DOCX: chỉ dùng JDK (`java.util.zip` + StAX); đọc `word/document.xml`, lấy `w:t`, mỗi `w:p` là một đoạn. Tắt DTD và
     thực thể ngoài (XXE), giới hạn 50 MB sau giải nén.
   - TXT: UTF-8, bỏ BOM.
4. **Trích đề bằng `prompt_template` `writing_extraction` v2** (V33; v1 ở V32). Code chỉ gửi giá trị thuần (`source_format` = pdf | docx | txt, danh sách topic, chữ của tệp), lời dặn model nằm hết trong prompt. Output theo JSON schema, có validate:
   `prompt_text`, `task_type`, `topic`, `cefr_level` A1–C2, `min_words`, `max_words`, `scoring_note`,
   `scoring_note_source` (`file` | `ai_suggested`, bắt buộc), `order`. Prompt nhận danh sách topic hợp lệ; topic ngoài danh
   sách bị đánh dấu `TOPIC_UNKNOWN` ở preview, không tự tạo topic. Server kiểm luật đề Writing sau khi nhận (20 ≤ min < max ≤ 300), bỏ đề rỗng
   (cảnh báo `PROMPT_TEXT_EMPTY`), cắt ở `import.writing_max_prompts` (mặc định 50, cảnh báo `TOO_MANY_PROMPTS`).
   Thinking LOW, nhiệt độ 0.1, thời gian chờ `ai.extraction_timeout_ms`.
5. **Kiểm trùng ngay lúc xử lý** (BR-14, `import.duplicate_similarity` = 0.95): embedding mỗi thẻ được giữ trong job để
   lúc lưu dùng lại nếu chữ không đổi, và để tính lại cảnh báo trùng trong tệp mỗi lần Admin sửa hoặc kiểm lại thẻ. Bản xem trước bị
   sửa trong lúc đang lưu hoặc kiểm lại → 409 `IMPORT_PREVIEW_CHANGED`, không ghi đè. Lưu mà không tạo được embedding → 503 `EMBEDDING_UNAVAILABLE`, không lưu đề nào.
6. **Hạn mức AI:** lỗi rate limit giữ job `queued` và hẹn chạy lại (`retry_at`); hết hạn mức ngày thì hẹn sang ngày mới
   của nhà cung cấp (`ai.quota_reset_timezone`), không thử lại vô ích.
7. Tệp nguồn giữ `import.source_retention_days` (90) ngày rồi job dọn xoá. Job đã xoá tệp nguồn không xử lý lại được (409 `IMPORT_SOURCE_DELETED`).

## Hệ quả

- Admin có tệp `.doc` phải tự lưu lại trước khi nhập (một thao tác trong Word / LibreOffice / Google Docs).
- Không thêm dependency (PDFBox, POI). PDF quét ảnh vẫn đọc được vì Gemini đọc PDF trực tiếp.
- PDF gửi nguyên tệp nên tốn token hơn văn bản; giới hạn 5 MB và 50 đề mỗi tệp giữ chi phí trong tầm.
