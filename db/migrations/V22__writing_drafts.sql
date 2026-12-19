-- Lô H (UC-10, BR-29): bài nháp Writing trên server (writing_submission.grading_status = 'draft').
ALTER TABLE writing_submission ADD COLUMN updated_at timestamptz;
CREATE INDEX idx_writing_drafts ON writing_submission(user_id, updated_at DESC) WHERE grading_status = 'draft';

INSERT INTO system_setting (setting_key, value, description) VALUES
 ('writing.max_drafts', '20', 'UC-10: số bài nháp Writing tối đa mỗi learner lưu trên server'),
 ('writing.draft_max_chars', '5000', 'UC-10: số ký tự tối đa của một bài nháp Writing')
ON CONFLICT (setting_key) DO NOTHING;
