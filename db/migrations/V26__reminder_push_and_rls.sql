-- Lô 6 (K15, K16, ADR 0009): nhắc học và "sắp mất streak" chỉ là push, không nằm trong hộp thư.
-- Chống gửi trùng: ngày local gần nhất đã gửi của từng loại; mỗi learner tối đa một dòng mỗi loại.
CREATE TABLE reminder_sent (
    user_id         uuid NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    type            varchar(24) NOT NULL CHECK (type IN ('daily_reminder', 'streak_at_risk')),
    last_local_date date NOT NULL,
    PRIMARY KEY (user_id, type)
);

-- Dòng nhắc cũ do bản trước ghi vào hộp thư: không còn là loại hiển thị ở đó
DELETE FROM notification WHERE type IN ('daily_reminder', 'streak_at_risk');

-- Bảng chỉ backend dùng: bật RLS, không tạo policy (như V1). Bốn bảng của V10, V23, V24 bị sót.
ALTER TABLE reminder_sent ENABLE ROW LEVEL SECURITY;
ALTER TABLE reauth_token  ENABLE ROW LEVEL SECURITY;
ALTER TABLE reauth_otp    ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_ban_sync ENABLE ROW LEVEL SECURITY;
ALTER TABLE rag_generation_log ENABLE ROW LEVEL SECURITY;
