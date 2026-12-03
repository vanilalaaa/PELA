-- V14: module gamification (SRS 3.12, 3.13; BR-10, BR-11, BR-12, BR-20, BR-22, BR-27, BR-36).

-- 1. Sổ ghi nhận sự kiện đã xử lý: gửi lại cùng (source, source_id) không cộng Star, bộ đếm, streak lần hai.
--    star_event chỉ có dòng khi số sao > 0 (CHECK 1–6), nên không đủ để chống trùng phiên 0 sao.
CREATE TABLE gamification_record (
    source       varchar(10) NOT NULL CHECK (source IN ('lesson', 'daily', 'weekly', 'writing', 'listening', 'final_test')),
    source_id    uuid NOT NULL,
    item_id      uuid,                                            -- lessonId / clipId: đếm bài KHÁC NHAU (ADR 0007)
    user_id      uuid NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    rating       int  NOT NULL CHECK (rating BETWEEN 0 AND 6),
    stars_added  int  NOT NULL CHECK (stars_added BETWEEN 0 AND 6),
    completed_at timestamptz NOT NULL,
    recorded_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (source, source_id)
);
CREATE INDEX idx_gamification_record_user ON gamification_record(user_id, completed_at DESC);
CREATE INDEX idx_gamification_record_item ON gamification_record(user_id, source, item_id) WHERE item_id IS NOT NULL;

-- 2. Mốc chúc mừng chờ hiển thị (huy hiệu mới, mốc streak) - GET /v1/milestones/pending, POST /v1/milestones/seen.
CREATE TABLE milestone (
    milestone_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      uuid NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    kind         varchar(8) NOT NULL CHECK (kind IN ('badge', 'streak')),
    payload      jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at   timestamptz NOT NULL DEFAULT now(),
    seen_at      timestamptz
);
CREATE INDEX idx_milestone_pending ON milestone(user_id, created_at) WHERE seen_at IS NULL;

ALTER TABLE gamification_record ENABLE ROW LEVEL SECURITY;
ALTER TABLE milestone ENABLE ROW LEVEL SECURITY;

-- 3. Cấu hình (MNT-3)
INSERT INTO system_setting (setting_key, value, description) VALUES
 ('streak.milestones', '[3, 7, 14, 30, 50, 100, 200, 365]', 'UC-13: độ dài streak tạo mốc chúc mừng (GET /v1/milestones/pending)')
ON CONFLICT (setting_key) DO NOTHING;
