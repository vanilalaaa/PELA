-- V17: lô C - phiên Lesson (UC-06; Lesson.Practice.Batch/Stars; BR-16, BR-21, BR-23, BR-36).

-- 1. Mỗi lần nộp Lesson là một phiên, id do client sinh: gửi lại cùng session_id (đồng bộ lại) trả đúng kết quả cũ.
--    Giữ lịch sử để tính "tốt nhất trước đó" (BR-36) và xem lại câu sai của lần gần nhất.
CREATE TABLE lesson_session (
    session_id    uuid PRIMARY KEY,                               -- do client sinh
    user_id       uuid NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    lesson_id     uuid NOT NULL REFERENCES lesson(lesson_id) ON DELETE CASCADE,
    correct_count int NOT NULL CHECK (correct_count >= 0),       -- câu đúng ngay lần đầu (BR-16)
    total_count   int NOT NULL CHECK (total_count >= 0),
    stars         int NOT NULL CHECK (stars BETWEEN 0 AND 5),
    previous_best int NOT NULL DEFAULT 0 CHECK (previous_best BETWEEN 0 AND 5),
    stars_added   int NOT NULL CHECK (stars_added BETWEEN 0 AND 5),   -- BR-36: phần tăng so với tốt nhất trước đó
    wrong_items   jsonb NOT NULL DEFAULT '[]'::jsonb,             -- câu sai ở lần đầu (GET /lessons/{id}/review)
    error_vocab_ids uuid[] NOT NULL DEFAULT '{}',                 -- BR-21: từ bị tăng error_count trong phiên
    started_at    timestamptz NOT NULL,
    completed_at  timestamptz NOT NULL,
    received_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_lesson_session_user_lesson ON lesson_session(user_id, lesson_id, completed_at DESC);
ALTER TABLE lesson_session ENABLE ROW LEVEL SECURITY;

-- 2. Lesson.Practice.Content: số câu ôn lấy từ Lesson liền trước, xen giữa từ mới.
INSERT INTO system_setting (setting_key, value, description) VALUES
 ('lesson.review_items_from_previous', '5', 'Lesson.Practice.Content: số câu ôn từ Lesson liền trước xen vào bài'),
 ('lesson.resume_state_max_bytes',     '65536', 'Lesson.Practice.Resume: dung lượng tối đa resume_state (PUT /lessons/{id}/progress)')
ON CONFLICT (setting_key) DO NOTHING;
