-- V25: K9 (ADR 0008) - Weekly Challenge cần tối thiểu số từ khác nhau (thẻ ôn + từ đã học trong Lesson);
-- ít hơn thì Chủ nhật đó phát Daily.
INSERT INTO system_setting (setting_key, value, description) VALUES
 ('challenge.weekly.min_words', '10',
  'K9: số từ khác nhau tối thiểu để phát Weekly Challenge; ít hơn thì Chủ nhật đó phát Daily')
ON CONFLICT (setting_key) DO NOTHING;
