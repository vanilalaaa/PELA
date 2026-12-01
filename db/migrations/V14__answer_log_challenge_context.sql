-- V14 — P11: đáp án ôn SM-2 (Daily/Weekly Challenge) ghi vào answer_log để idempotent theo answer_id
-- do client sinh (BR-23) và server tính lại SM-2 từ đáp án thô (BR-3, SM2.Update).
ALTER TABLE answer_log DROP CONSTRAINT answer_log_context_type_check;
ALTER TABLE answer_log ADD CONSTRAINT answer_log_context_type_check
    CHECK (context_type IN ('lesson', 'final_test', 'placement', 'level_up', 'challenge'));

COMMENT ON COLUMN answer_log.context_id IS
    'lesson -> lesson_id; final_test / placement / level_up -> attempt_id của bảng *_attempt tương ứng; challenge -> challenge_session.challenge_id.';

-- Phục vụ GET /v1/review-cards/due: lọc thẻ trong pool theo user và ngày đến hạn đã có idx_review_card_due.
