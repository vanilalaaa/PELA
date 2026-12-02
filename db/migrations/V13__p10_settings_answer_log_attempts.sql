-- V13 — P10: cấu hình còn thiếu (MNT-3), đáp án thô cho answer_log (BR-23),
-- bài thi online do server sinh và lưu bộ câu lúc bắt đầu (BR-19, BR-20, AS-12), index cho truy vấn nóng.

-- ---------------------------------------------------------------------
-- 1. system_setting còn thiếu. Giá trị lấy đúng từ SRS; mã BR/AS/UC ghi ở description.
-- ---------------------------------------------------------------------
INSERT INTO system_setting (setting_key, value, description) VALUES
 ('challenge.daily.size_by_minutes',  '{"5":10,"10":12,"20":15,"30":15}',
  'UC-21, Challenge.Generate.Size: số câu Daily Challenge theo learner_profile.daily_goal_minutes (5 phút ≈ 10 câu, từ 20 phút ≈ 15 câu)'),
 ('challenge.weekly.size_by_minutes', '{"5":25,"10":30,"20":35,"30":40}',
  'UC-22, Weekly.Generate.Size (25-40 câu) theo daily_goal_minutes. Thiếu từ: ưu tiên thẻ đến hạn + thẻ yếu -> bù bằng thẻ khác trong review pool -> vẫn thiếu thì một từ xuất hiện ở dạng câu khác (tối đa 2 dạng/từ); không bù bằng từ mới'),
 ('srs.default_ef',                   '2.5',   'BR-20, AS-13, 4.1.12: Easiness Factor mặc định của thẻ mới'),
 ('srs.ef_floor',                     '1.3',   'BR-4: EF không bao giờ thấp hơn giá trị này'),
 ('srs.quality_correct',              '5',     'AS-10: q khi trả lời đúng'),
 ('srs.quality_incorrect',            '2',     'AS-10: q khi trả lời sai'),
 ('srs.reinforce_after_incorrect',    '3',     'BR-26, AS-11: số lần sai liên tiếp thì đặt EF = sàn, interval 1, needs_reinforcement = true'),
 ('srs.first_intervals_days',         '[1,6]', 'SM2.Update (3.7.2): interval của lần đúng thứ 1 và thứ 2; từ lần 3 = interval trước × EF'),
 ('srs.weak_error_count',             '2',     'BR-6: error_count >= giá trị này thì từ là "yếu" khi tốt nghiệp Topic'),
 ('lesson.max_incorrect_attempts',    '3',     'BR-21: sai liên tiếp bấy nhiêu lần trong Lesson thì hiện đáp án, cho qua và tăng error_count'),
 ('final_test.question_count',        '20',    'BR-20: số câu mỗi lượt Final Test (rút ngẫu nhiên từ từ vựng của Topic)'),
 ('final_test.pass_percent',          '80',    'BR-20: điểm đạt Final Test (%)'),
 ('final_test.max_attempts_per_cycle','3',     'BR-20: số lượt Final Test trước khi khoá (1 lần đầu + 2 lần thi lại)'),
 ('placement.pass_percent',           '80',    'BR-19: điểm đạt Placement Test (%)'),
 ('placement.question_count_min',     '10',    'Placement.Test.Trigger: số câu tối thiểu'),
 ('placement.question_count_max',     '15',    'Placement.Test.Trigger: số câu tối đa'),
 ('assessment.abandon_timeout_minutes','60',
  'BR-19, BR-20: Placement/Final Test không giới hạn giờ làm bài; deadline_at = attempted_at + giá trị này chỉ để đóng bài bỏ dở (expired), không hiển thị như giờ thi. Level-Up dùng level_up.duration_minutes (AS-12)'),
 ('leaderboard.timezone',             '"Asia/Ho_Chi_Minh"', 'BR-12: múi giờ tham chiếu của tuần xếp hạng (thứ Hai 00:00 - Chủ nhật 23:59)'),
 ('leaderboard.global_top_n',         '100',   'BR-12, Leaderboard.Scope.Global: số người hiển thị ở bảng Global'),
 ('leaderboard.recompute_minutes',    '15',    'BR-12, Leaderboard.Realtime: chu kỳ tính lại leaderboard_entry (tối đa)'),
 ('sync.batch_min',                   '20',    'Offline.Sync.Batch: số bản ghi tối thiểu mỗi lô gửi'),
 ('sync.batch_max',                   '50',    'Offline.Sync.Batch: số bản ghi tối đa mỗi lô gửi'),
 ('sync.interval_minutes',            '5',     'Offline.Sync.Trigger: chu kỳ đồng bộ khi đang online'),
 ('sync.conflict_retention_days',     '30',    'DI-4, Offline.Sync.Conflict: số ngày giữ bản thua trong sync_conflict'),
 ('sync.log_retention_days',          '90',    'DI-2: số ngày giữ sync_log'),
 ('notification.retention_days',      '90',    'DI-6: số ngày giữ thông báo trong app'),
 ('report.closed_retention_days',     '365',   'DI-7: số ngày giữ user_report / app_report đã đóng (12 tháng)'),
 ('import.source_retention_days',     '90',    'DI-9: số ngày giữ file nguồn đã nhập trong Storage riêng tư'),
 ('writing.retention_months',         '12',    'DI-1: số tháng giữ bài Writing và nhận xét AI')
ON CONFLICT (setting_key) DO NOTHING;

-- Key cũ: chỉ sửa description cho đúng mã SRS, không đổi giá trị
UPDATE system_setting SET description = d.description, updated_at = now()
FROM (VALUES
 ('star.bands',                    'BR-16, BR-17 (AS-4): % đúng -> Star cho Daily/Weekly Challenge, Lesson Practice, Listening'),
 ('weekly.bonus_star_on_perfect',  'BR-17 (AS-6): Weekly Challenge đúng 100% được thêm 1 sao (tối đa 6)'),
 ('final_test.unlock_stars',       'BR-20 (AS-5): số Star cần tích luỹ sau khi Topic bị khoá để mở 1 lượt Final Test'),
 ('streak.restores_per_month',     'BR-27: số lần khôi phục streak tối đa mỗi tháng (theo giờ local, đặt lại ngày 1)'),
 ('srs.weak_graduation_ef',        'BR-20, BR-6 (AS-13): EF của từ yếu khi qua Topic = 2.5 trừ một lần sai theo AS-10'),
 ('profile.name_cooldown_days',    'BR-32: số ngày chờ giữa hai lần đổi tên hiển thị'),
 ('profile.username_cooldown_days','BR-32: số ngày chờ giữa hai lần đổi username'),
 ('writing.vocab_suggestions_max', 'BR-30: số "từ đáng học" tối đa mỗi bài Writing')
) AS d(setting_key, description)
WHERE system_setting.setting_key = d.setting_key;

-- ---------------------------------------------------------------------
-- 2. Index cho truy vấn nóng
-- ---------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_notification_unread ON notification(user_id) WHERE read_at IS NULL;   -- đếm chuông chưa đọc
CREATE INDEX IF NOT EXISTS idx_sync_conflict_user ON sync_conflict(user_id);

-- ---------------------------------------------------------------------
-- 3. answer_log: lưu đáp án thô để server chấm lại (BR-23)
-- ---------------------------------------------------------------------
ALTER TABLE answer_log
    ADD COLUMN question_type    varchar(20)
               CHECK (question_type IN ('mcq', 'fill_blank', 'word_order', 'spelling', 'listen_choose')),
    ADD COLUMN question_payload jsonb,
    ADD COLUMN user_answer      jsonb;

COMMENT ON COLUMN answer_log.question_type IS
    'Dạng câu đã phát. Nullable chỉ cho dữ liệu cũ; bản ghi mới bắt buộc có (use case kiểm tra).';
COMMENT ON COLUMN answer_log.question_payload IS
    'Snapshot câu đã phát (vocab, phương án). Không tin đáp án đúng trong payload client: server kiểm tra vocab thuộc Lesson/Topic/attempt và phương án đúng nằm trong các phương án đã phát. Bản ghi mới bắt buộc có.';
COMMENT ON COLUMN answer_log.user_answer IS
    'Đáp án thô learner chọn/nhập. Bản ghi mới bắt buộc có.';
COMMENT ON COLUMN answer_log.is_correct IS
    'Do SERVER tính từ user_answer + dữ liệu vocabulary/questions của attempt (BR-23), không lấy từ client.';
COMMENT ON COLUMN answer_log.context_id IS
    'lesson -> lesson_id; final_test / placement / level_up -> attempt_id của bảng *_attempt tương ứng.';

-- ---------------------------------------------------------------------
-- 4. Bài thi online: server sinh bộ câu và lưu lúc start; tính lượt ngay khi start.
--    in_progress: đang làm (làm tiếp được khi còn hạn, đáp án đã lưu ở answer_log)
--    submitted  : đã nộp; expired: quá deadline_at, chấm phần đã trả lời, câu trống tính sai.
--    DEFAULT 'submitted' chỉ để các dòng cũ hợp lệ; use case luôn ghi 'in_progress' khi start.
-- ---------------------------------------------------------------------
ALTER TABLE final_test_attempt
    ADD COLUMN status       varchar(12) NOT NULL DEFAULT 'submitted'
               CHECK (status IN ('in_progress', 'submitted', 'expired')),
    ADD COLUMN questions    jsonb,
    ADD COLUMN deadline_at  timestamptz,
    ADD COLUMN submitted_at timestamptz,
    ALTER COLUMN score  DROP NOT NULL,
    ALTER COLUMN passed DROP NOT NULL;
UPDATE final_test_attempt SET submitted_at = attempted_at WHERE submitted_at IS NULL;
ALTER TABLE final_test_attempt
    ADD CONSTRAINT chk_final_test_finished CHECK (
        status = 'in_progress' OR (score IS NOT NULL AND passed IS NOT NULL AND submitted_at IS NOT NULL)),
    ADD CONSTRAINT chk_final_test_open CHECK (
        status <> 'in_progress' OR (questions IS NOT NULL AND deadline_at IS NOT NULL));
CREATE UNIQUE INDEX uq_final_test_one_open ON final_test_attempt(user_id, topic_id) WHERE status = 'in_progress';
COMMENT ON COLUMN final_test_attempt.attempted_at IS 'Thời điểm bắt đầu lượt thi (lượt được tính ngay khi start, BR-20).';
COMMENT ON COLUMN final_test_attempt.questions IS 'Bộ câu server sinh lúc start, kèm đáp án; API không trả đáp án cho client.';
COMMENT ON COLUMN final_test_attempt.deadline_at IS 'attempted_at + assessment.abandon_timeout_minutes; chỉ để đóng bài bỏ dở, không phải giờ thi.';

ALTER TABLE placement_test_attempt
    ADD COLUMN status       varchar(12) NOT NULL DEFAULT 'submitted'
               CHECK (status IN ('in_progress', 'submitted', 'expired')),
    ADD COLUMN questions    jsonb,
    ADD COLUMN deadline_at  timestamptz,
    ADD COLUMN submitted_at timestamptz,
    ALTER COLUMN score  DROP NOT NULL,
    ALTER COLUMN passed DROP NOT NULL;
UPDATE placement_test_attempt SET submitted_at = attempted_at WHERE submitted_at IS NULL;
ALTER TABLE placement_test_attempt
    ADD CONSTRAINT chk_placement_finished CHECK (
        status = 'in_progress' OR (score IS NOT NULL AND passed IS NOT NULL AND submitted_at IS NOT NULL)),
    ADD CONSTRAINT chk_placement_open CHECK (
        status <> 'in_progress' OR (questions IS NOT NULL AND deadline_at IS NOT NULL));
-- UNIQUE(user_id) có sẵn (BR-19 chỉ một lần) nên đã đảm bảo tối đa một bài in_progress.
COMMENT ON COLUMN placement_test_attempt.attempted_at IS 'Thời điểm bắt đầu (lượt duy nhất được dùng ngay khi start, BR-19).';
COMMENT ON COLUMN placement_test_attempt.questions IS 'Bộ câu server sinh lúc start từ vocabulary của cấp kiểm tra, kèm đáp án; API không trả đáp án.';
COMMENT ON COLUMN placement_test_attempt.deadline_at IS 'attempted_at + assessment.abandon_timeout_minutes; expired vẫn xếp cấp theo bảng tỉ lệ BR-19.';

-- level_up_attempt đã có status (in_progress, submitted, abandoned, expired), started_at, deadline_at, submitted_at.
ALTER TABLE level_up_attempt
    ADD COLUMN questions jsonb,
    ALTER COLUMN question_ids DROP NOT NULL;
ALTER TABLE level_up_attempt
    ADD CONSTRAINT chk_level_up_finished CHECK (
        status NOT IN ('submitted', 'expired') OR (score IS NOT NULL AND passed IS NOT NULL AND submitted_at IS NOT NULL)),
    ADD CONSTRAINT chk_level_up_open CHECK (status <> 'in_progress' OR questions IS NOT NULL);
COMMENT ON COLUMN level_up_attempt.questions IS 'Bộ câu server sinh lúc start (theo luật từ vocabulary của cấp đích, AS-12), kèm đáp án.';
COMMENT ON COLUMN level_up_attempt.question_ids IS 'Cũ; Level-Up sinh từ vocabulary nên không bắt buộc. Dùng questions.';
COMMENT ON COLUMN level_up_attempt.deadline_at IS 'started_at + level_up.duration_minutes (AS-12), hiển thị cho learner.';
