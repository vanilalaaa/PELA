-- Lô E (UC-05, UC-26): giới hạn tìm kiếm người dùng đọc từ system_setting (MNT-3).
INSERT INTO system_setting (setting_key, value, description) VALUES
 ('social.search_min_chars',   '2',  'Friend.Search.Query: số ký tự tối thiểu của từ khoá (sau khi bỏ khoảng trắng)'),
 ('social.search_max_results', '20', 'Friend.Search.Query: số kết quả tối đa mỗi lần tìm')
ON CONFLICT (setting_key) DO NOTHING;
