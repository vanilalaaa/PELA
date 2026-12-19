-- Lô G (UC-18): số từ mỗi Topic khi nhập lộ trình từ CSV đọc từ system_setting (MNT-3).
INSERT INTO system_setting (setting_key, value, description) VALUES
 ('roadmap.topic_min_words', '20', 'UC-18 E2: số từ tối thiểu của một Topic khi nhập CSV'),
 ('roadmap.topic_max_words', '30', 'UC-18 E2: số từ tối đa của một Topic khi nhập CSV')
ON CONFLICT (setting_key) DO NOTHING;
