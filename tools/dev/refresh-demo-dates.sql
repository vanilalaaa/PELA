-- refresh-demo-dates.sql — CHỈ DÙNG CHO DEV. Không chạy trên production.
--
-- Dời mọi mốc thời gian của learner giả trong db/seed/R__dev_seed_learners.sql về hôm nay
-- (giờ Asia/Ho_Chi_Minh): delta = hôm nay − dev.seed_meta.anchor_date, rồi đặt anchor_date = hôm nay.
-- Chỉ đụng bản ghi có id cố định của seed (learner de5e0000-…, id de5e…); dữ liệu khác giữ nguyên.
-- Chạy lại được: lần sau cùng ngày delta = 0, không đổi gì.
--
-- Cách chạy (chuỗi kết nối lấy từ biến môi trường của bạn, không ghi vào file):
--   psql "<chuỗi kết nối DB dev>" -v ON_ERROR_STOP=1 -f tools/dev/refresh-demo-dates.sql

BEGIN;

CREATE TEMP TABLE demo_shift ON COMMIT DROP AS
SELECT (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS today,
       (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - value AS delta
FROM dev.seed_meta WHERE key = 'anchor_date';

CREATE TEMP TABLE demo_user ON COMMIT DROP AS
SELECT user_id FROM users WHERE user_id::text LIKE 'de5e0000-0000-4000-8000-%';

UPDATE users u SET suspended_until = suspended_until + s.delta * interval '1 day'
FROM demo_shift s WHERE s.delta <> 0 AND u.user_id IN (SELECT user_id FROM demo_user) AND suspended_until IS NOT NULL;

UPDATE streak t SET broken_on = broken_on + s.delta, last_active_date = last_active_date + s.delta,
       restores_month = CASE WHEN restores_month IS NOT NULL THEN date_trunc('month', s.today)::date END
FROM demo_shift s WHERE s.delta <> 0 AND t.user_id IN (SELECT user_id FROM demo_user);

-- streak_day: dời khoá chính → chép ra, xoá, chèn lại (tránh đụng unique giữa chừng)
CREATE TEMP TABLE demo_streak_day ON COMMIT DROP AS
SELECT d.user_id, d.local_date + s.delta AS local_date, d.kind
FROM streak_day d CROSS JOIN demo_shift s
WHERE s.delta <> 0 AND d.user_id IN (SELECT user_id FROM demo_user);
DELETE FROM streak_day WHERE user_id IN (SELECT user_id FROM demo_streak_day);
INSERT INTO streak_day (user_id, local_date, kind) SELECT user_id, local_date, kind FROM demo_streak_day;

UPDATE topic_progress t SET locked_at = locked_at + s.delta * interval '1 day',
       unlocked_at = unlocked_at + s.delta * interval '1 day', completed_at = completed_at + s.delta * interval '1 day'
FROM demo_shift s WHERE s.delta <> 0 AND t.user_id IN (SELECT user_id FROM demo_user);

UPDATE lesson_progress t SET completed_at = completed_at + s.delta * interval '1 day'
FROM demo_shift s WHERE s.delta <> 0 AND t.user_id IN (SELECT user_id FROM demo_user);

UPDATE final_test_attempt t SET attempted_at = attempted_at + s.delta * interval '1 day',
       submitted_at = submitted_at + s.delta * interval '1 day', deadline_at = deadline_at + s.delta * interval '1 day'
FROM demo_shift s WHERE s.delta <> 0 AND t.user_id IN (SELECT user_id FROM demo_user);

UPDATE review_card t SET next_review_date = next_review_date + s.delta,
       last_reviewed_at = last_reviewed_at + s.delta * interval '1 day'
FROM demo_shift s WHERE s.delta <> 0 AND t.user_id IN (SELECT user_id FROM demo_user);

UPDATE star_event t SET earned_at = earned_at + s.delta * interval '1 day', local_date = local_date + s.delta,
       local_week_start = date_trunc('week', local_date + s.delta)::date
FROM demo_shift s WHERE s.delta <> 0 AND t.user_id IN (SELECT user_id FROM demo_user);

-- Leaderboard của learner giả: tính lại từ star_event (tuần hiện tại + all-time)
DELETE FROM leaderboard_entry
WHERE user_id IN (SELECT user_id FROM demo_user) AND (SELECT delta FROM demo_shift) <> 0;
INSERT INTO leaderboard_entry (user_id, period, period_start, star_total, rank)
SELECT user_id, 'weekly', w, total, row_number() OVER (ORDER BY total DESC, user_id)
FROM (SELECT e.user_id, date_trunc('week', s.today)::date AS w, sum(e.stars)::int AS total
      FROM star_event e JOIN users u USING (user_id) CROSS JOIN demo_shift s
      WHERE s.delta <> 0 AND e.user_id IN (SELECT user_id FROM demo_user) AND u.status = 'active'
        AND e.local_week_start = date_trunc('week', s.today)::date
      GROUP BY e.user_id, s.today) AS t
ON CONFLICT DO NOTHING;
INSERT INTO leaderboard_entry (user_id, period, period_start, star_total, rank)
SELECT user_id, 'all_time', date '1970-01-01', total, row_number() OVER (ORDER BY total DESC, user_id)
FROM (SELECT e.user_id, sum(e.stars)::int AS total
      FROM star_event e JOIN users u USING (user_id) CROSS JOIN demo_shift s
      WHERE s.delta <> 0 AND e.user_id IN (SELECT user_id FROM demo_user) AND u.status = 'active'
      GROUP BY e.user_id) AS t
ON CONFLICT DO NOTHING;

UPDATE friendship t SET created_at = created_at + s.delta * interval '1 day'
FROM demo_shift s WHERE s.delta <> 0 AND t.friendship_id::text LIKE 'de5ef000-%';
UPDATE user_block t SET created_at = created_at + s.delta * interval '1 day'
FROM demo_shift s WHERE s.delta <> 0 AND t.blocker_id IN (SELECT user_id FROM demo_user)
                    AND t.blocked_id IN (SELECT user_id FROM demo_user);
UPDATE user_report t SET created_at = created_at + s.delta * interval '1 day',
       resolved_at = resolved_at + s.delta * interval '1 day'
FROM demo_shift s WHERE s.delta <> 0 AND t.report_id::text LIKE 'de5e7e00-%';
UPDATE app_report t SET created_at = created_at + s.delta * interval '1 day',
       resolved_at = resolved_at + s.delta * interval '1 day'
FROM demo_shift s WHERE s.delta <> 0 AND t.report_id::text LIKE 'de5eae00-%';
UPDATE app_rating t SET created_at = created_at + s.delta * interval '1 day'
FROM demo_shift s WHERE s.delta <> 0 AND t.rating_id::text LIKE 'de5ea700-%';
UPDATE notification t SET created_at = created_at + s.delta * interval '1 day',
       read_at = read_at + s.delta * interval '1 day'
FROM demo_shift s WHERE s.delta <> 0 AND t.notification_id::text LIKE 'de5eb000-%';

UPDATE dev.seed_meta m SET value = s.today FROM demo_shift s WHERE m.key = 'anchor_date' AND s.delta <> 0;

COMMIT;
