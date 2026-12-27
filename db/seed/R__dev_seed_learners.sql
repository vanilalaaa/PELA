-- R__dev_seed_learners.sql — learner giả cho demo (chỉ profile dev, chạy sau R__dev_seed.sql vì cần từ vựng).
-- Không có mật khẩu nên không đăng nhập được; tên/email giả (*@pela.local), không có dữ liệu cá nhân thật.
-- Chạy lại được: id cố định + ON CONFLICT DO NOTHING; UPDATE chỉ chạm learner giả còn 'unverified'.
--
-- Mốc thời gian: mọi ngày/giờ = anchor_date ± n ngày (anchor lưu ở dev.seed_meta, lần đầu = hôm nay theo giờ VN).
-- Dữ liệu cũ dần theo thời gian: chạy tools/dev/refresh-demo-dates.sql để dời về hôm nay.
--
-- Learner (id de5e0000-0000-4000-8000-00000000000N):
--   1 Minh Anh  A2  streak 45 ngày; Travel xong; có thẻ ôn đến hạn
--   2 Bảo       A2  streak 12 bị đứt hôm qua (khôi phục được, BR-27)
--   3 Chi       A2  Travel xong: 6 thẻ đến hạn hôm nay + 2 thẻ needs_reinforcement (BR-26)
--   4 Dũng      A1  Daily Life bị khoá sau 3 lần trượt Final Test, stars_earned_since_lock = 25 (BR-20)
--   5 Em, 6 Giang  chặn nhau hai chiều (BR-31)
--   7 Hoa       A2  bạn của 1
--   8 Khoa      A2  bị ban tạm thời sau báo cáo (UC-29)
-- Bạn bè: 1-2, 1-3, 2-3, 7-1 accepted; 4 -> 1 pending. Báo cáo người dùng / sự cố app / đánh giá app cho màn Admin.

-- Bảng dev-only (schema riêng, không lộ qua API của Supabase). Không tồn tại ở test thường / prod.
CREATE SCHEMA IF NOT EXISTS dev;
CREATE TABLE IF NOT EXISTS dev.seed_meta (
    key   text PRIMARY KEY,
    value date NOT NULL
);
-- Sổ ghi các dòng do tools/dev/attach-demo-data.sql tạo ở bảng không có id riêng, để làm mới chỉ xoá đúng các dòng đó
CREATE TABLE IF NOT EXISTS dev.demo_ledger (
    user_id    uuid  NOT NULL,
    table_name text  NOT NULL,
    row_key    jsonb NOT NULL,
    PRIMARY KEY (user_id, table_name, row_key)
);
INSERT INTO dev.seed_meta (key, value)
VALUES ('anchor_date', (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)
ON CONFLICT DO NOTHING;

CREATE TEMP TABLE seed_anchor ON COMMIT DROP AS
SELECT value AS d, date_trunc('week', value)::date AS w FROM dev.seed_meta WHERE key = 'anchor_date';

CREATE TEMP TABLE seed_learner ON COMMIT DROP AS
SELECT n, ('de5e0000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid AS user_id,
       full_name, username, cefr_level, goal
FROM (VALUES
 (1, 'Minh Anh Demo', 'demo_minhanh', 'A2', 20),
 (2, 'Bao Demo',      'demo_bao',     'A2', 10),
 (3, 'Chi Demo',      'demo_chi',     'A2', 30),
 (4, 'Dung Demo',     'demo_dung',    'A1', 5),
 (5, 'Em Demo',       'demo_em',      'A1', 10),
 (6, 'Giang Demo',    'demo_giang',   'A1', 20),
 (7, 'Hoa Demo',      'demo_hoa',     'A2', 30),
 (8, 'Khoa Demo',     'demo_khoa',    'A2', 10)
) AS l(n, full_name, username, cefr_level, goal);

-- ---------------------------------------------------------------------
-- 1. Tài khoản (trigger trg_auth_user_created tạo public.users)
-- ---------------------------------------------------------------------
INSERT INTO auth.users (id, email, raw_user_meta_data)
SELECT user_id, 'learner' || n || '@pela.local', jsonb_build_object('full_name', full_name)
FROM seed_learner
ON CONFLICT DO NOTHING;

UPDATE users u SET status = 'active', cefr_level = l.cefr_level, username = l.username
FROM seed_learner l
WHERE u.user_id = l.user_id AND u.status = 'unverified' AND l.n <> 8;

-- Learner 8 bị ban tạm thời 7 ngày từ hôm qua (khớp user_report đã xử lý ở mục 6)
UPDATE users u SET status = 'suspended', cefr_level = 'A2', username = 'demo_khoa',
       suspended_until = ((a.d + 6) + time '08:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
       suspend_reason = 'Spam trong lời mời kết bạn'
FROM seed_anchor a
WHERE u.user_id = 'de5e0000-0000-4000-8000-000000000008' AND u.status = 'unverified';

INSERT INTO learner_profile (user_id, occupation, learning_goals, interests, daily_goal_minutes, self_assessed_level)
SELECT user_id, CASE WHEN n % 3 = 0 THEN 'working' WHEN n % 3 = 1 THEN 'university' ELSE 'high_school' END,
       ARRAY['daily_communication', 'travel'], ARRAY['travel', 'tech', 'food'], goal, cefr_level
FROM seed_learner
ON CONFLICT DO NOTHING;

INSERT INTO level_progress (user_id, cefr_level, status)
SELECT l.user_id, lv.level,
       CASE WHEN lv.level < l.cefr_level THEN 'completed' WHEN lv.level = l.cefr_level THEN 'unlocked' ELSE 'locked' END
FROM seed_learner l
CROSS JOIN (VALUES ('A1'), ('A2'), ('B1'), ('B2'), ('C1'), ('C2')) AS lv(level)
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------
-- 2. Streak (BR-11, BR-27)
-- ---------------------------------------------------------------------
INSERT INTO streak (user_id, current_streak, longest_streak, restores_used, restores_month,
                    broken_streak, broken_on, last_active_date)
SELECT l.user_id, s.cur, s.longest, s.restores_used,
       CASE WHEN s.restores_used > 0 THEN date_trunc('month', a.d)::date END,
       s.broken, CASE WHEN s.broken IS NOT NULL THEN a.d - 1 END, a.d - s.last_offset
FROM seed_learner l
JOIN (VALUES (1, 45, 60, 0, NULL::int, 0), (2, 0, 20, 1, 12, 2), (3, 5, 14, 0, NULL, 0), (4, 3, 10, 0, NULL, 0),
             (5, 1, 4, 0, NULL, 0), (6, 2, 6, 0, NULL, 0), (7, 9, 9, 0, NULL, 0), (8, 1, 3, 0, NULL, 0))
     AS s(n, cur, longest, restores_used, broken, last_offset) USING (n)
CROSS JOIN seed_anchor a
ON CONFLICT DO NOTHING;

-- Ngày hoạt động: learner 2 học 12 ngày liền tới hôm kia rồi lỡ hôm qua
INSERT INTO streak_day (user_id, local_date, kind)
SELECT l.user_id, s.last_active_date - g, 'active'
FROM seed_learner l
JOIN streak s USING (user_id)
CROSS JOIN LATERAL generate_series(0, GREATEST(COALESCE(s.broken_streak, s.current_streak), 1) - 1) AS g
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------
-- 3. Tiến độ lộ trình + Final Test bị khoá (BR-20)
-- ---------------------------------------------------------------------
INSERT INTO topic_progress (user_id, topic_id, status, stars_earned_since_lock, unlock_cycle,
                            locked_at, unlocked_at, completed_at)
SELECT ('de5e0000-0000-4000-8000-' || lpad(t.n::text, 12, '0'))::uuid, t.topic_id::uuid, t.status, t.since_lock, 1,
       CASE WHEN t.status = 'locked' THEN ((a.d - 3) + time '20:20') AT TIME ZONE 'Asia/Ho_Chi_Minh' END,
       ((a.d - 30) + time '19:00') AT TIME ZONE 'Asia/Ho_Chi_Minh',
       CASE WHEN t.status = 'completed' THEN ((a.d - 10) + time '20:00') AT TIME ZONE 'Asia/Ho_Chi_Minh' END
FROM (VALUES
 (1, '70000000-0000-4000-8000-000000000001', 'completed',   0),
 (1, '70000000-0000-4000-8000-000000000006', 'in_progress', 0),
 (2, '70000000-0000-4000-8000-000000000001', 'in_progress', 0),
 (3, '70000000-0000-4000-8000-000000000001', 'completed',   0),
 (3, '70000000-0000-4000-8000-000000000006', 'available',   0),
 (4, '70000000-0000-4000-8000-000000000003', 'locked',      25),
 (5, '70000000-0000-4000-8000-000000000003', 'in_progress', 0),
 (6, '70000000-0000-4000-8000-000000000003', 'available',   0),
 (7, '70000000-0000-4000-8000-000000000001', 'in_progress', 0),
 (8, '70000000-0000-4000-8000-000000000001', 'available',   0)
) AS t(n, topic_id, status, since_lock)
CROSS JOIN seed_anchor a
ON CONFLICT DO NOTHING;

-- Lesson đã học của các topic completed / locked
INSERT INTO lesson_progress (progress_id, user_id, lesson_id, status, stars_earned, correct_count, total_count, completed_at)
SELECT ('de5e1e' || lpad(l.n::text, 2, '0') || '-0000-4000-8000-' || right(ls.lesson_id::text, 12))::uuid,
       l.user_id, ls.lesson_id, 'completed', 3 + (ls.order_index % 3), 8 + (ls.order_index % 3), 10,
       ((a.d - 20 + ls.order_index) + time '19:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM topic_progress tp
JOIN seed_learner l USING (user_id)
JOIN lesson ls ON ls.topic_id = tp.topic_id
CROSS JOIN seed_anchor a
WHERE tp.status IN ('completed', 'locked')
ON CONFLICT DO NOTHING;

INSERT INTO final_test_attempt (attempt_id, user_id, topic_id, unlock_cycle, attempt_number, score, passed,
                                attempted_at, status, submitted_at)
SELECT ('de5efa00-0000-4000-8000-' || lpad(k::text, 12, '0'))::uuid,
       'de5e0000-0000-4000-8000-000000000004', '70000000-0000-4000-8000-000000000003', 1, k, sc, false,
       ((a.d - 6 + k) + time '20:00') AT TIME ZONE 'Asia/Ho_Chi_Minh', 'submitted',
       ((a.d - 6 + k) + time '20:15') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM (VALUES (1, 55), (2, 65), (3, 70)) AS f(k, sc)
CROSS JOIN seed_anchor a
WHERE EXISTS (SELECT 1 FROM users WHERE user_id = 'de5e0000-0000-4000-8000-000000000004')
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------
-- 4. Review pool (BR-3, BR-4, BR-26)
--    Learner 3: 6 thẻ đến hạn hôm nay, 2 thẻ needs_reinforcement, còn lại hẹn sau.
--    Learner 1: 4 thẻ đến hạn, 2 mastered, còn lại hẹn sau.
--    Learner 4: từ của Daily Life (chưa vào pool) có error_count tích luỹ ở Lesson (BR-21).
-- ---------------------------------------------------------------------
CREATE TEMP TABLE seed_topic_word ON COMMIT DROP AS
SELECT lsn.topic_id, lv.vocab_id, row_number() OVER (PARTITION BY lsn.topic_id ORDER BY lsn.order_index, v.word) AS k
FROM lesson_vocab lv
JOIN lesson lsn USING (lesson_id)
JOIN vocabulary v USING (vocab_id)
WHERE lsn.topic_id IN ('70000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000003');

INSERT INTO review_card (card_id, user_id, vocab_id, easiness_factor, interval_days, repetition_count, error_count,
                         next_review_date, last_reviewed_at, status, consecutive_incorrect_count,
                         needs_reinforcement, origin, in_pool)
SELECT ('de5ec0' || lpad(c.n::text, 2, '0') || '-0000-4000-8000-' || lpad(w.k::text, 12, '0'))::uuid,
       ('de5e0000-0000-4000-8000-' || lpad(c.n::text, 12, '0'))::uuid, w.vocab_id,
       c.ef, c.interval_days, c.rep, c.err, a.d + c.due_in,
       CASE WHEN c.in_pool THEN ((a.d - c.reviewed_ago) + time '07:30') AT TIME ZONE 'Asia/Ho_Chi_Minh' END,
       c.status, c.cons_incorrect, c.reinforce, 'topic', c.in_pool
FROM seed_topic_word w
CROSS JOIN seed_anchor a
CROSS JOIN LATERAL (
    SELECT 3 AS n, true AS in_pool,
           CASE WHEN w.k <= 6 THEN 2.36 WHEN w.k <= 8 THEN 1.30 ELSE 2.50 END::numeric AS ef,
           CASE WHEN w.k <= 6 THEN 3 WHEN w.k <= 8 THEN 1 ELSE 6 END AS interval_days,
           CASE WHEN w.k <= 6 THEN 2 WHEN w.k <= 8 THEN 0 ELSE 2 END AS rep,
           CASE WHEN w.k BETWEEN 7 AND 8 THEN 3 ELSE 0 END AS err,
           CASE WHEN w.k <= 8 THEN 0 ELSE 1 + (w.k % 7)::int END AS due_in,
           CASE WHEN w.k <= 6 THEN 3 ELSE 1 END AS reviewed_ago,
           CASE WHEN w.k <= 6 THEN 'review' WHEN w.k <= 8 THEN 'lapsed' ELSE 'review' END AS status,
           CASE WHEN w.k BETWEEN 7 AND 8 THEN 3 ELSE 0 END AS cons_incorrect,
           w.k BETWEEN 7 AND 8 AS reinforce
    WHERE w.topic_id = '70000000-0000-4000-8000-000000000001'
    UNION ALL
    SELECT 1, true,
           CASE WHEN w.k <= 4 THEN 2.50 WHEN w.k <= 6 THEN 2.80 ELSE 2.50 END::numeric,
           CASE WHEN w.k <= 4 THEN 6 WHEN w.k <= 6 THEN 30 ELSE 6 END,
           CASE WHEN w.k <= 4 THEN 2 WHEN w.k <= 6 THEN 5 ELSE 2 END,
           0,
           CASE WHEN w.k <= 4 THEN 0 ELSE 2 + (w.k % 9)::int END,
           CASE WHEN w.k <= 4 THEN 6 ELSE 2 END,
           CASE WHEN w.k BETWEEN 5 AND 6 THEN 'mastered' ELSE 'review' END,
           0, false
    WHERE w.topic_id = '70000000-0000-4000-8000-000000000001'
    UNION ALL
    SELECT 4, false, 2.50::numeric, 0, 0, CASE WHEN w.k <= 5 THEN 2 ELSE 0 END, 0, 0, 'learning', 0, false
    WHERE w.topic_id = '70000000-0000-4000-8000-000000000003' AND w.k <= 12
) AS c
WHERE EXISTS (SELECT 1 FROM users u WHERE u.user_id = ('de5e0000-0000-4000-8000-' || lpad(c.n::text, 12, '0'))::uuid)
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------
-- 5. Star (BR-10, BR-12): sự kiện trong tuần hiện tại + vài tuần trước; leaderboard + user_stats tính từ đó
-- ---------------------------------------------------------------------
INSERT INTO star_event (event_id, user_id, source, source_id, stars, earned_at, local_date, local_week_start)
SELECT eid, l.user_id, src, eid, 1 + ((l.n * 3 + j) % 5), (ld + time '19:30') AT TIME ZONE 'Asia/Ho_Chi_Minh',
       ld, date_trunc('week', ld)::date
FROM seed_learner l
CROSS JOIN seed_anchor a
JOIN (VALUES (1, 6), (2, 3), (3, 5), (4, 4), (5, 2), (6, 3), (7, 5), (8, 1)) AS c(n, this_week) USING (n)
CROSS JOIN LATERAL generate_series(0, c.this_week + 3) AS j
CROSS JOIN LATERAL (SELECT
    ('de5e50' || lpad(l.n::text, 2, '0') || '-0000-4000-8000-' || lpad(j::text, 12, '0'))::uuid AS eid,
    CASE WHEN j % 2 = 0 THEN 'daily' ELSE 'lesson' END AS src,
    CASE WHEN j < c.this_week THEN GREATEST(a.w, a.d - j) ELSE a.w - 7 * (j - c.this_week + 1) + 2 END AS ld
) AS e
ON CONFLICT DO NOTHING;

INSERT INTO user_stats (user_id, lessons_completed, words_mastered, final_tests_passed, writings_submitted,
                        listening_completed, daily_challenges_done, friends_count, star_total)
SELECT l.user_id,
       (SELECT count(*) FROM lesson_progress p WHERE p.user_id = l.user_id AND p.status = 'completed'),
       (SELECT count(*) FROM review_card r WHERE r.user_id = l.user_id AND r.status IN ('review', 'mastered')),
       (SELECT count(*) FROM topic_progress t WHERE t.user_id = l.user_id AND t.status = 'completed'),
       0, 0,
       (SELECT count(*) FROM star_event s WHERE s.user_id = l.user_id AND s.source = 'daily'),
       0,
       (SELECT COALESCE(sum(stars), 0) FROM star_event s WHERE s.user_id = l.user_id)
FROM seed_learner l
WHERE EXISTS (SELECT 1 FROM users u WHERE u.user_id = l.user_id)
ON CONFLICT DO NOTHING;

-- Bảng xếp hạng vật chất hoá (job P14 sẽ tính lại); learner bị khoá không xếp hạng
INSERT INTO leaderboard_entry (user_id, period, period_start, star_total, rank)
SELECT user_id, 'weekly', w, total, row_number() OVER (ORDER BY total DESC, user_id)
FROM (SELECT s.user_id, a.w, sum(s.stars)::int AS total
      FROM star_event s JOIN seed_learner l USING (user_id) JOIN users u USING (user_id) CROSS JOIN seed_anchor a
      WHERE s.local_week_start = a.w AND u.status = 'active'
      GROUP BY s.user_id, a.w) AS t
ON CONFLICT DO NOTHING;

INSERT INTO leaderboard_entry (user_id, period, period_start, star_total, rank)
SELECT user_id, 'all_time', date '1970-01-01', total, row_number() OVER (ORDER BY total DESC, user_id)
FROM (SELECT s.user_id, sum(s.stars)::int AS total
      FROM star_event s JOIN seed_learner l USING (user_id) JOIN users u USING (user_id)
      WHERE u.status = 'active'
      GROUP BY s.user_id) AS t
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------
-- 6. Xã hội + Admin: bạn bè, chặn, báo cáo người dùng, báo cáo sự cố, đánh giá app, thông báo
-- ---------------------------------------------------------------------
INSERT INTO friendship (friendship_id, user_id, friend_id, status, created_at)
SELECT ('de5ef000-0000-4000-8000-' || lpad(f.k::text, 12, '0'))::uuid,
       ('de5e0000-0000-4000-8000-' || lpad(f.a::text, 12, '0'))::uuid,
       ('de5e0000-0000-4000-8000-' || lpad(f.b::text, 12, '0'))::uuid,
       f.status, ((s.d - f.days_ago) + time '18:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM (VALUES (1, 1, 2, 'accepted', 40), (2, 1, 3, 'accepted', 30), (3, 2, 3, 'accepted', 20),
             (4, 7, 1, 'accepted', 10), (5, 4, 1, 'pending', 1)) AS f(k, a, b, status, days_ago)
CROSS JOIN seed_anchor s
WHERE EXISTS (SELECT 1 FROM users WHERE user_id = 'de5e0000-0000-4000-8000-000000000007')
ON CONFLICT DO NOTHING;

INSERT INTO user_block (blocker_id, blocked_id, created_at)
SELECT ('de5e0000-0000-4000-8000-' || lpad(b.x::text, 12, '0'))::uuid,
       ('de5e0000-0000-4000-8000-' || lpad(b.y::text, 12, '0'))::uuid,
       ((s.d - 5) + time '21:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM (VALUES (5, 6), (6, 5)) AS b(x, y)
CROSS JOIN seed_anchor s
WHERE EXISTS (SELECT 1 FROM users WHERE user_id = 'de5e0000-0000-4000-8000-000000000006')
ON CONFLICT DO NOTHING;

INSERT INTO user_report (report_id, reporter_id, target_id, reason, note, status, action, ban_days,
                         resolved_by, resolved_at, created_at)
SELECT ('de5e7e00-0000-4000-8000-' || lpad(r.k::text, 12, '0'))::uuid,
       ('de5e0000-0000-4000-8000-' || lpad(r.reporter::text, 12, '0'))::uuid,
       ('de5e0000-0000-4000-8000-' || lpad(r.target::text, 12, '0'))::uuid,
       r.reason, r.note, r.status, r.action, r.ban_days,
       CASE WHEN r.status <> 'open' THEN 'ad000000-0000-4000-8000-000000000001'::uuid END,
       CASE WHEN r.status <> 'open' THEN ((s.d - 1) + time '08:00') AT TIME ZONE 'Asia/Ho_Chi_Minh' END,
       ((s.d - r.days_ago) + time '12:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM (VALUES
 (1, 7, 8, 'spam',           NULL,                              'actioned',  'ban_temporary', 7,    2),
 (2, 2, 6, 'offensive_name', NULL,                              'open',      NULL,            NULL, 1),
 (3, 3, 5, 'other',          'Gửi lời mời kết bạn liên tục',    'open',      NULL,            NULL, 0),
 (4, 1, 6, 'impersonation',  NULL,                              'dismissed', NULL,            NULL, 4)
) AS r(k, reporter, target, reason, note, status, action, ban_days, days_ago)
CROSS JOIN seed_anchor s
WHERE EXISTS (SELECT 1 FROM users WHERE user_id = 'de5e0000-0000-4000-8000-000000000008')
ON CONFLICT DO NOTHING;

INSERT INTO app_report (report_id, user_id, category, message, source, context, question_id, status,
                        resolution_note, resolved_by, resolved_at, created_at)
SELECT ('de5eae00-0000-4000-8000-' || lpad(r.k::text, 12, '0'))::uuid,
       ('de5e0000-0000-4000-8000-' || lpad(r.n::text, 12, '0'))::uuid,
       r.category, r.message, r.source, r.context::jsonb, r.question_id::uuid, r.status, r.note,
       CASE WHEN r.status <> 'open' THEN 'ad000000-0000-4000-8000-000000000001'::uuid END,
       CASE WHEN r.status <> 'open' THEN ((s.d - 1) + time '09:00') AT TIME ZONE 'Asia/Ho_Chi_Minh' END,
       ((s.d - r.days_ago) + time '10:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM (VALUES
 (1, 1, 'bug', 'Bấm "Tiếp tục" ở Lesson 2 thì app bị treo vài giây.', 'settings',
  '{"screen":"LessonPractice","appVersion":"0.1.0","device":"Pixel 7","os":"Android 15"}', NULL, 'open', NULL, 0),
 (2, 2, 'wrong_content', 'Câu hỏi số 1 bài nghe check-in có vẻ sai đáp án.', 'shake',
  '{"screen":"ListeningSession","appVersion":"0.1.0","device":"iPhone 13","os":"iOS 18"}',
  '9b000000-0000-4000-8000-000000000101', 'open', NULL, 1),
 (3, 3, 'suggestion', 'Nên có chế độ tối cho màn hình học ban đêm.', 'settings',
  '{"screen":"Settings","appVersion":"0.1.0","device":"Galaxy A54","os":"Android 14"}', NULL, 'resolved',
  'Đã đưa vào kế hoạch, cảm ơn bạn.', 3)
) AS r(k, n, category, message, source, context, question_id, status, note, days_ago)
CROSS JOIN seed_anchor s
WHERE EXISTS (SELECT 1 FROM users WHERE user_id = 'de5e0000-0000-4000-8000-000000000003')
ON CONFLICT DO NOTHING;
-- DB đã nạp seed cũ: đổi khoá app_version thành appVersion như openapi và mobile (API-94)
UPDATE app_report
SET context = context - 'app_version' || jsonb_build_object('appVersion', context -> 'app_version')
WHERE report_id::text LIKE 'de5eae00-0000-4000-8000-%' AND context ? 'app_version';

INSERT INTO app_rating (rating_id, user_id, stars, comment, app_version, created_at)
SELECT ('de5ea700-0000-4000-8000-' || lpad(r.n::text, 12, '0'))::uuid,
       ('de5e0000-0000-4000-8000-' || lpad(r.n::text, 12, '0'))::uuid,
       r.stars, r.comment, '0.1.0', ((s.d - r.n) + time '21:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM (VALUES (1, 5, NULL), (2, 4, NULL), (3, 3, 'Muốn có thêm bài nghe ở cấp A2.'),
             (4, 2, 'Final Test khó quá, bị khoá mất rồi.'), (5, 1, 'App hay bị văng khi mất mạng.')) AS r(n, stars, comment)
CROSS JOIN seed_anchor s
WHERE EXISTS (SELECT 1 FROM users WHERE user_id = 'de5e0000-0000-4000-8000-000000000005')
ON CONFLICT DO NOTHING;

INSERT INTO notification (notification_id, user_id, type, payload, read_at, created_at)
SELECT ('de5eb000-0000-4000-8000-' || lpad(x.k::text, 12, '0'))::uuid,
       'de5e0000-0000-4000-8000-000000000001', x.type, x.payload::jsonb,
       CASE WHEN x.is_read THEN ((s.d - x.days_ago) + time '20:30') AT TIME ZONE 'Asia/Ho_Chi_Minh' END,
       ((s.d - x.days_ago) + time '20:00') AT TIME ZONE 'Asia/Ho_Chi_Minh'
FROM (VALUES
 (1, 'friend_request', '{"requestId":"de5ef000-0000-4000-8000-000000000005","fromUserId":"de5e0000-0000-4000-8000-000000000004"}', false, 1),
 (2, 'level_completed', '{"level":"A1","nextLevel":"A2"}', true, 3)
) AS x(k, type, payload, is_read, days_ago)
CROSS JOIN seed_anchor s
WHERE EXISTS (SELECT 1 FROM users WHERE user_id = 'de5e0000-0000-4000-8000-000000000001')
ON CONFLICT DO NOTHING;
