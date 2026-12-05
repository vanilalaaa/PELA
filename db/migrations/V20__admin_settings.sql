-- Lô G (UC-16, UC-29): giới hạn thao tác Admin đọc từ system_setting (MNT-3).
INSERT INTO system_setting (setting_key, value, description) VALUES
 ('admin.suspend_max_days', '3650', 'UC-16, UC-29: số ngày khoá tối đa khi khoá có thời hạn (khoá vĩnh viễn không giới hạn)'),
 ('admin.bulk_max_accounts', '100', 'UC-16 A1: số tài khoản tối đa mỗi lần khoá/mở khoá hàng loạt'),
 ('admin.dashboard_timezone', '"Asia/Ho_Chi_Minh"', 'UC-20: múi giờ chia ngày/tháng cho biểu đồ Dashboard')
ON CONFLICT (setting_key) DO NOTHING;
