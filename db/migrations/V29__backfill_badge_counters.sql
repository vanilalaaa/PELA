-- Trước đây số bạn và số từ đã học không được ghi vào user_stats, nên huy hiệu Kết bạn và Từ vựng không bao giờ đạt.
-- Điền lại từ dữ liệu gốc; huy hiệu được trao ở lần xét kế tiếp (UC-13), không tạo hàng loạt thông báo khi migrate.
INSERT INTO user_stats (user_id, words_mastered, friends_count)
SELECT u.user_id, c.words, c.friends
FROM users u
CROSS JOIN LATERAL (
    SELECT (SELECT count(*) FROM review_card rc
            WHERE rc.user_id = u.user_id AND rc.status IN ('review', 'mastered'))::int AS words,   -- AS-14
           (SELECT count(*) FROM friendship f
            WHERE f.status = 'accepted' AND u.user_id IN (f.user_id, f.friend_id))::int AS friends
) c
WHERE c.words > 0 OR c.friends > 0
ON CONFLICT (user_id) DO UPDATE
SET words_mastered = EXCLUDED.words_mastered, friends_count = EXCLUDED.friends_count, updated_at = now();
