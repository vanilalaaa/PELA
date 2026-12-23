-- V36: dọn ảnh chụp đã tải lên nhưng không gắn vào báo cáo sự cố nào (UC-31, SEC-7).
--   DI-7 chỉ xoá ảnh khi đóng báo cáo, nên ảnh bị bỏ dở phải theo dõi riêng từ lúc cấp URL tải lên.

CREATE TABLE app_report_screenshot_upload (
    path      varchar(255) PRIMARY KEY,   -- {userId}/{uuid}.{jpg|png}; không khoá ngoại để xoá tài khoản rồi vẫn dọn được tệp
    signed_at timestamptz NOT NULL
);

-- Chỉ backend dùng: bật RLS, không tạo policy
ALTER TABLE app_report_screenshot_upload ENABLE ROW LEVEL SECURITY;

INSERT INTO system_setting (setting_key, value, description) VALUES
 ('report.screenshot_unused_days', '7', 'UC-31: số ngày giữ ảnh chụp đã tải lên mà chưa có báo cáo sự cố nào dùng; đủ dài để báo cáo xếp hàng khi offline kịp gửi');
