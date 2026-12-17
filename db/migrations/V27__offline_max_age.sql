-- V27: K36 (ADR 0014) - bài làm offline (Lesson, Challenge) nộp muộn quá hạn thì từ chối.
INSERT INTO system_setting (setting_key, value, description) VALUES
 ('sync.offline_max_age_days', '3',
  'K36: số ngày tối đa từ lúc làm xong bài offline đến lúc server nhận; quá hạn thì OFFLINE_SESSION_EXPIRED')
ON CONFLICT (setting_key) DO NOTHING;
