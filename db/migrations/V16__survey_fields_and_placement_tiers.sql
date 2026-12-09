-- V16: lô B - khảo sát định hướng 5 câu cố định (SRS 3.4.2 Onboarding.Survey.Present, Onboarding.Profile.Store),
-- luật ánh xạ theo trường (AS-3) và bảng xếp cấp dự phòng của Placement (BR-19, UC-03 bước 4).

-- 1. Mỗi câu khảo sát gắn với một cột learner_profile. Văn bản và lựa chọn vẫn do Admin sửa được;
--    key lựa chọn là giá trị lưu vào learner_profile.
ALTER TABLE survey_question
    ADD COLUMN field_key   varchar(30) UNIQUE
               CHECK (field_key IN ('occupation', 'learning_goals', 'interests', 'daily_goal_minutes', 'self_assessed_level')),
    ADD COLUMN max_choices int NOT NULL DEFAULT 1 CHECK (max_choices >= 1),
    ADD COLUMN required    boolean NOT NULL DEFAULT true;

-- Câu hỏi tự do cũ (chỉ có ở dữ liệu dev) không ánh xạ được vào learner_profile: tắt và dời vị trí,
-- giữ lại dòng để không mất dữ liệu.
UPDATE survey_question SET is_active = false, position = position + 1000 WHERE field_key IS NULL;
-- Luật cũ khớp theo question_id: tắt và dời priority.
UPDATE survey_level_rule SET is_active = false, priority = priority + 1000;

INSERT INTO survey_question (question_id, position, text, options, field_key, max_choices, required) VALUES
 ('5e000000-0000-4000-8000-000000000101', 1, 'Bạn là ai?',
  '[{"key":"high_school","text":"Học sinh"},{"key":"university","text":"Sinh viên"},{"key":"working","text":"Người đi làm"},{"key":"other","text":"Khác"}]',
  'occupation', 1, true),
 ('5e000000-0000-4000-8000-000000000102', 2, 'Bạn học tiếng Anh để làm gì? (tối đa 3)',
  '[{"key":"school","text":"Học tập ở trường"},{"key":"certificate","text":"Thi chứng chỉ"},{"key":"daily_communication","text":"Giao tiếp hằng ngày"},{"key":"travel","text":"Du lịch"},{"key":"work","text":"Công việc"},{"key":"entertainment","text":"Xem phim, nghe nhạc"}]',
  'learning_goals', 3, true),
 ('5e000000-0000-4000-8000-000000000103', 3, 'Bạn thích chủ đề nào?',
  '[{"key":"family","text":"Gia đình"},{"key":"school","text":"Trường học"},{"key":"travel","text":"Du lịch"},{"key":"food","text":"Ẩm thực"},{"key":"sport","text":"Thể thao"},{"key":"music","text":"Âm nhạc"},{"key":"movie","text":"Phim ảnh"},{"key":"tech","text":"Công nghệ"},{"key":"animal","text":"Động vật"},{"key":"health","text":"Sức khoẻ"}]',
  'interests', 10, false),
 ('5e000000-0000-4000-8000-000000000104', 4, 'Mỗi ngày bạn dành bao nhiêu phút để học?',
  '[{"key":"5","text":"5 phút"},{"key":"10","text":"10 phút"},{"key":"20","text":"20 phút"},{"key":"30","text":"30 phút"}]',
  'daily_goal_minutes', 1, true),
 ('5e000000-0000-4000-8000-000000000105', 5, 'Bạn tự đánh giá trình độ tiếng Anh của mình?',
  '[{"key":"A1","text":"Mới bắt đầu (A1)"},{"key":"A2","text":"Sơ cấp (A2)"},{"key":"B1","text":"Trung cấp (B1)"},{"key":"B2","text":"Trung cao cấp (B2)"},{"key":"C1","text":"Cao cấp (C1)"},{"key":"C2","text":"Thành thạo (C2)"}]',
  'self_assessed_level', 1, false)
ON CONFLICT DO NOTHING;

-- 2. Luật ánh xạ mặc định (Onboarding.Survey.Map, AS-3): answer_pattern khớp theo field_key; trường nhiều lựa chọn
--    khớp khi danh sách đã chọn có giá trị đó. Khớp theo priority tăng dần, {} là luật mặc định.
--    Mặc định theo trình độ tự đánh giá; không chọn thì A1. Admin sửa bảng này để đổi cách ánh xạ.
INSERT INTO survey_level_rule (rule_id, answer_pattern, cefr_level, priority) VALUES
 ('5e100000-0000-4000-8000-000000000101', '{"self_assessed_level":"C2"}', 'C2', 1),
 ('5e100000-0000-4000-8000-000000000102', '{"self_assessed_level":"C1"}', 'C1', 2),
 ('5e100000-0000-4000-8000-000000000103', '{"self_assessed_level":"B2"}', 'B2', 3),
 ('5e100000-0000-4000-8000-000000000104', '{"self_assessed_level":"B1"}', 'B1', 4),
 ('5e100000-0000-4000-8000-000000000105', '{"self_assessed_level":"A2"}', 'A2', 5),
 ('5e100000-0000-4000-8000-000000000106', '{}', 'A1', 100)
ON CONFLICT DO NOTHING;

-- 3. BR-19 / UC-03 bước 4: điểm < placement.pass_percent thì xếp theo bảng này, khoá = cấp định hướng.
--    Mỗi bậc {minPercent, level}: chọn bậc có minPercent lớn nhất <= tỉ lệ đúng (so theo cận dưới, không làm tròn).
INSERT INTO system_setting (setting_key, value, description) VALUES
 ('placement.fallback_tiers',
  '{"A2":[{"minPercent":0,"level":"A1"}],
    "B1":[{"minPercent":0,"level":"A1"}],
    "B2":[{"minPercent":0,"level":"A1"},{"minPercent":40,"level":"A2"}],
    "C1":[{"minPercent":0,"level":"A1"},{"minPercent":27,"level":"A2"},{"minPercent":54,"level":"B1"}],
    "C2":[{"minPercent":0,"level":"A1"},{"minPercent":20,"level":"A2"},{"minPercent":40,"level":"B1"},{"minPercent":60,"level":"B2"}]}',
  'BR-19, UC-03 bước 4: cấp dự phòng khi trượt Placement, theo cấp định hướng và tỉ lệ đúng')
ON CONFLICT (setting_key) DO NOTHING;
