-- 1. API-56: tiêu đề và đoạn trích của bài viết (UC-10, Writing.History.List).
--    title: learner tự đặt, chỉ cho bài tự do; NULL thì hiển thị 8 từ đầu của bài. excerpt: 140 ký tự đầu, backend tính khi lưu.
ALTER TABLE writing_submission
    ADD COLUMN title   varchar(100) CHECK (title IS NULL OR prompt_source = 'freeform'),
    ADD COLUMN excerpt varchar(140);

UPDATE writing_submission
SET excerpt = left(btrim(regexp_replace(submitted_text, '\s+', ' ', 'g')), 140);

-- 2. API-68: quy tắc username do client và server dùng chung. Cột users.username là varchar(30) nên độ dài tối đa không quá 30.
INSERT INTO system_setting (setting_key, value, description) VALUES
 ('profile.username_pattern',    '"^[a-z0-9._]+$"', 'Friend.Search.Query: ký tự được dùng trong username (sau khi đổi sang chữ thường)'),
 ('profile.username_min_length', '3',               'Độ dài username tối thiểu'),
 ('profile.username_max_length', '30',              'Độ dài username tối đa (cột users.username varchar(30))')
ON CONFLICT (setting_key) DO NOTHING;
