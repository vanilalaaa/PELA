-- V35: ảnh chụp trong báo cáo sự cố và dọn audio nháp của job nhập.

-- UC-31, SEC-7: ảnh nằm ở bucket riêng tư app-report-screenshots (tạo tay, xem backend/README.md), tối đa 2 MB
UPDATE system_setting
SET value = '2048', description = 'UC-31: dung lượng tối đa (KB) của ảnh chụp đính kèm báo cáo sự cố (JPEG, PNG)'
WHERE setting_key = 'report.screenshot_max_kb';

-- Một ảnh chỉ thuộc một báo cáo: đóng báo cáo này không được xoá ảnh của báo cáo khác (DI-7)
CREATE UNIQUE INDEX uq_app_report_screenshot ON app_report(screenshot_path) WHERE screenshot_path IS NOT NULL;

-- DI-9: job dọn biết job nhập nào còn WAV nháp chưa xoá được, để thử lại khi Storage lỗi
ALTER TABLE import_job ADD COLUMN draft_audio_deleted_at timestamptz;
COMMENT ON COLUMN import_job.draft_audio_deleted_at IS
  'DI-9: lúc job dọn xác nhận không còn WAV nháp của job nhập đã lưu hoặc huỷ; null = chưa dọn';
CREATE INDEX idx_import_job_draft_purge ON import_job(finished_at)
  WHERE draft_audio_deleted_at IS NULL AND kind = 'listening_csv' AND status IN ('saved', 'cancelled');
