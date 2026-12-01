-- attach-demo-data.sql — CHỈ DÙNG CHO DEV. Không chạy trên production.
--
-- Gắn dữ liệu demo vào một tài khoản thật đã đăng ký qua /auth/register, để demo trên máy thật:
--   streak 7 ngày, thẻ ôn đến hạn hôm nay + 2 thẻ needs_reinforcement (BR-26), Topic A1 Daily Life bị khoá
--   với stars_earned_since_lock = 25 (BR-20), Star tuần này + leaderboard, bạn bè với learner giả của seed.
-- Cần seed dev (db/seed/R__dev_seed*.sql) đã chạy trên DB đó.
--
-- An toàn:
--   * Một transaction; không thấy email → báo lỗi, rollback, không ghi gì.
--   * Chỉ INSERT … ON CONFLICT DO NOTHING: dữ liệu học thật của tài khoản (nếu có) không bị ghi đè.
--   * Làm mới: chạy lại sẽ xoá rồi tạo lại CHỈ dữ liệu do script này tạo cho email đó — bảng có id riêng nhận
--     id tất định dải 'de3a…', bảng khoá ghép được ghi sổ ở dev.demo_ledger. Không đụng dữ liệu người khác.
--   * Hạn chế: tài khoản đã có streak / user_stats / tiến độ Topic A1 Daily Life thì các phần đó giữ nguyên.
--
-- Cách chạy (chuỗi kết nối lấy từ biến môi trường của bạn, không ghi vào file):
--   psql "<chuỗi kết nối DB dev>" -v ON_ERROR_STOP=1 -v email=ban@example.com -f tools/dev/attach-demo-data.sql

\set ON_ERROR_STOP on

BEGIN;

SELECT set_config('pela.demo_email', :'email', true);

CREATE TEMP TABLE demo_target ON COMMIT DROP AS
SELECT user_id,
       (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS d,
       date_trunc('week', (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)::date AS w
FROM users WHERE lower(email) = lower(current_setting('pela.demo_email'));

DO $$
BEGIN
  IF (SELECT count(*) FROM demo_target) <> 1 THEN
    RAISE EXCEPTION 'attach-demo-data: không tìm thấy tài khoản với email đã cho';
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- 1. Xoá dữ liệu demo lần trước của chính tài khoản này
-- ---------------------------------------------------------------------
DELETE FROM review_card        WHERE user_id = (SELECT user_id FROM demo_target) AND card_id::text       LIKE 'de3a%';
DELETE FROM star_event         WHERE user_id = (SELECT user_id FROM demo_target) AND event_id::text      LIKE 'de3a%';
DELETE FROM final_test_attempt WHERE user_id = (SELECT user_id FROM demo_target) AND attempt_id::text    LIKE 'de3a%';
DELETE FROM notification       WHERE user_id = (SELECT user_id FROM demo_target) AND notification_id::text LIKE 'de3a%';
DELETE FROM friendship         WHERE (user_id = (SELECT user_id FROM demo_target) OR friend_id = (SELECT user_id FROM demo_target))
                                 AND friendship_id::text LIKE 'de3a%';

DELETE FROM streak t USING dev.demo_ledger l
WHERE l.user_id = t.user_id AND l.table_name = 'streak' AND t.user_id = (SELECT user_id FROM demo_target);
DELETE FROM streak_day t USING dev.demo_ledger l
WHERE l.user_id = t.user_id AND l.table_name = 'streak_day' AND t.local_date = (l.row_key->>'local_date')::date
  AND t.user_id = (SELECT user_id FROM demo_target);
DELETE FROM topic_progress t USING dev.demo_ledger l
WHERE l.user_id = t.user_id AND l.table_name = 'topic_progress' AND t.topic_id = (l.row_key->>'topic_id')::uuid
  AND t.user_id = (SELECT user_id FROM demo_target);
DELETE FROM user_stats t USING dev.demo_ledger l
WHERE l.user_id = t.user_id AND l.table_name = 'user_stats' AND t.user_id = (SELECT user_id FROM demo_target);
DELETE FROM leaderboard_entry t USING dev.demo_ledger l
WHERE l.user_id = t.user_id AND l.table_name = 'leaderboard_entry'
  AND t.period = l.row_key->>'period' AND t.period_start = (l.row_key->>'period_start')::date
  AND t.user_id = (SELECT user_id FROM demo_target);
DELETE FROM dev.demo_ledger WHERE user_id = (SELECT user_id FROM demo_target);

-- ---------------------------------------------------------------------
-- 2. Streak 7 ngày (BR-11)
-- ---------------------------------------------------------------------
WITH ins AS (
  INSERT INTO streak (user_id, current_streak, longest_streak, last_active_date)
  SELECT user_id, 7, 7, d FROM demo_target
  ON CONFLICT DO NOTHING RETURNING user_id)
INSERT INTO dev.demo_ledger (user_id, table_name, row_key) SELECT user_id, 'streak', '{}'::jsonb FROM ins;

WITH ins AS (
  INSERT INTO streak_day (user_id, local_date, kind)
  SELECT x.user_id, x.d - g, 'active'
  FROM demo_target x CROSS JOIN generate_series(0, 6) AS g
  WHERE EXISTS (SELECT 1 FROM dev.demo_ledger l WHERE l.user_id = x.user_id AND l.table_name = 'streak')
  ON CONFLICT DO NOTHING RETURNING user_id, local_date)
INSERT INTO dev.demo_ledger (user_id, table_name, row_key)
SELECT user_id, 'streak_day', jsonb_build_object('local_date', local_date) FROM ins;

-- ---------------------------------------------------------------------
-- 3. Topic A1 Daily Life bị khoá, 25/30 sao (BR-20) + 3 lượt trượt
-- ---------------------------------------------------------------------
WITH ins AS (
  INSERT INTO topic_progress (user_id, topic_id, status, stars_earned_since_lock, unlock_cycle, locked_at, unlocked_at)
  SELECT user_id, '70000000-0000-4000-8000-000000000003', 'locked', 25, 1,
         ((d - 2) + time '20:20') AT TIME ZONE 'Asia/Ho_Chi_Minh', ((d - 20) + time '19:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
  FROM demo_target
  ON CONFLICT DO NOTHING RETURNING user_id, topic_id)
INSERT INTO dev.demo_ledger (user_id, table_name, row_key)
SELECT user_id, 'topic_progress', jsonb_build_object('topic_id', topic_id) FROM ins;

INSERT INTO final_test_attempt (attempt_id, user_id, topic_id, unlock_cycle, attempt_number, score, passed,
                                attempted_at, status, submitted_at)
SELECT ('de3a' || substr(md5(x.user_id::text || ':final_test:' || k), 5))::uuid,
       x.user_id, '70000000-0000-4000-8000-000000000003', 1, k, sc, false,
       ((x.d - 5 + k) + time '20:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', 'submitted',
       ((x.d - 5 + k) + time '20:15') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM demo_target x CROSS JOIN (VALUES (1, 50), (2, 65), (3, 75)) AS f(k, sc)
WHERE EXISTS (SELECT 1 FROM dev.demo_ledger l WHERE l.user_id = x.user_id AND l.table_name = 'topic_progress')
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------
-- 4. Thẻ ôn từ Travel A2: 6 đến hạn hôm nay, 2 needs_reinforcement, 4 hẹn sau (BR-3, BR-26)
-- ---------------------------------------------------------------------
INSERT INTO review_card (card_id, user_id, vocab_id, easiness_factor, interval_days, repetition_count, error_count,
                         next_review_date, last_reviewed_at, status, consecutive_incorrect_count,
                         needs_reinforcement, origin, in_pool)
SELECT ('de3a' || substr(md5(x.user_id::text || ':review_card:' || w.vocab_id), 5))::uuid,
       x.user_id, w.vocab_id,
       CASE WHEN w.k <= 6 THEN 2.36 WHEN w.k <= 8 THEN 1.30 ELSE 2.50 END,
       CASE WHEN w.k <= 6 THEN 3 WHEN w.k <= 8 THEN 1 ELSE 6 END,
       CASE WHEN w.k <= 6 THEN 2 WHEN w.k <= 8 THEN 0 ELSE 2 END,
       CASE WHEN w.k BETWEEN 7 AND 8 THEN 3 ELSE 0 END,
       CASE WHEN w.k <= 8 THEN x.d ELSE x.d + (w.k::int - 6) END,
       ((x.d - CASE WHEN w.k <= 6 THEN 3 ELSE 1 END) + time '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh',
       CASE WHEN w.k BETWEEN 7 AND 8 THEN 'lapsed' ELSE 'review' END,
       CASE WHEN w.k BETWEEN 7 AND 8 THEN 3 ELSE 0 END,
       w.k BETWEEN 7 AND 8, 'topic', true
FROM demo_target x
CROSS JOIN (SELECT lv.vocab_id, row_number() OVER (ORDER BY lsn.order_index, v.word) AS k
            FROM lesson_vocab lv JOIN lesson lsn USING (lesson_id) JOIN vocabulary v USING (vocab_id)
            WHERE lsn.topic_id = '70000000-0000-4000-8000-000000000001') AS w
WHERE w.k <= 12
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------
-- 5. Star tuần này + user_stats + leaderboard (BR-10, BR-12)
-- ---------------------------------------------------------------------
INSERT INTO star_event (event_id, user_id, source, source_id, stars, earned_at, local_date, local_week_start)
SELECT e.eid, x.user_id, CASE WHEN j % 2 = 0 THEN 'daily' ELSE 'lesson' END, e.eid, 2 + (j % 4),
       (e.ld + time '19:30') AT TIME ZONE 'Asia/Ho_Chi_Minh', e.ld, x.w
FROM demo_target x
CROSS JOIN generate_series(0, 4) AS j
CROSS JOIN LATERAL (SELECT ('de3a' || substr(md5(x.user_id::text || ':star_event:' || j), 5))::uuid AS eid,
                           GREATEST(x.w, x.d - j) AS ld) AS e
ON CONFLICT DO NOTHING;

WITH ins AS (
  INSERT INTO user_stats (user_id, star_total)
  SELECT x.user_id, (SELECT COALESCE(sum(stars), 0) FROM star_event s WHERE s.user_id = x.user_id)
  FROM demo_target x
  ON CONFLICT DO NOTHING RETURNING user_id)
INSERT INTO dev.demo_ledger (user_id, table_name, row_key) SELECT user_id, 'user_stats', '{}'::jsonb FROM ins;

WITH mine AS (
  SELECT x.user_id, x.w,
         (SELECT COALESCE(sum(stars), 0) FROM star_event s WHERE s.user_id = x.user_id AND s.local_week_start = x.w)::int AS week_total,
         (SELECT COALESCE(sum(stars), 0) FROM star_event s WHERE s.user_id = x.user_id)::int AS all_total
  FROM demo_target x),
ins AS (
  INSERT INTO leaderboard_entry (user_id, period, period_start, star_total, rank)
  SELECT m.user_id, 'weekly', m.w, m.week_total,
         1 + (SELECT count(*) FROM leaderboard_entry e
              WHERE e.period = 'weekly' AND e.period_start = m.w AND e.star_total > m.week_total)
  FROM mine m
  UNION ALL
  SELECT m.user_id, 'all_time', date '1970-01-01', m.all_total,
         1 + (SELECT count(*) FROM leaderboard_entry e WHERE e.period = 'all_time' AND e.star_total > m.all_total)
  FROM mine m
  ON CONFLICT DO NOTHING RETURNING user_id, period, period_start)
INSERT INTO dev.demo_ledger (user_id, table_name, row_key)
SELECT user_id, 'leaderboard_entry', jsonb_build_object('period', period, 'period_start', period_start) FROM ins;

-- ---------------------------------------------------------------------
-- 6. Bạn bè với learner giả: Minh Anh, Bảo đã kết bạn; Chi gửi lời mời đang chờ + thông báo
-- ---------------------------------------------------------------------
INSERT INTO friendship (friendship_id, user_id, friend_id, status, created_at)
SELECT ('de3a' || substr(md5(x.user_id::text || ':friendship:' || f.other), 5))::uuid,
       CASE WHEN f.status = 'pending' THEN f.other::uuid ELSE x.user_id END,
       CASE WHEN f.status = 'pending' THEN x.user_id ELSE f.other::uuid END,
       f.status, ((x.d - f.days_ago) + time '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM demo_target x
CROSS JOIN (VALUES ('de5e0000-0000-4000-8000-000000000001', 'accepted', 5),
                   ('de5e0000-0000-4000-8000-000000000002', 'accepted', 3),
                   ('de5e0000-0000-4000-8000-000000000003', 'pending', 0)) AS f(other, status, days_ago)
WHERE EXISTS (SELECT 1 FROM users u WHERE u.user_id = f.other::uuid)
  AND x.user_id <> f.other::uuid
ON CONFLICT DO NOTHING;

INSERT INTO notification (notification_id, user_id, type, payload, created_at)
SELECT ('de3a' || substr(md5(x.user_id::text || ':notification:friend_request'), 5))::uuid, x.user_id, 'friend_request',
       '{"from_user_id":"de5e0000-0000-4000-8000-000000000003"}'::jsonb, now()
FROM demo_target x
WHERE EXISTS (SELECT 1 FROM friendship f WHERE f.friend_id = x.user_id AND f.status = 'pending'
                AND f.user_id = 'de5e0000-0000-4000-8000-000000000003')
ON CONFLICT DO NOTHING;

COMMIT;
