-- ADR 0013: xác thực lại trước thao tác nhạy cảm (UC-04, Account.Delete, SEC-5).
-- Chỉ lưu hash SHA-256 của token và OTP; token dùng một lần, gắn với purpose.
CREATE TABLE reauth_token (
    token_hash  text PRIMARY KEY,
    user_id     uuid NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    purpose     text NOT NULL CHECK (purpose IN ('delete_account', 'change_email', 'change_password')),
    expires_at  timestamptz NOT NULL,
    used_at     timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_reauth_token_user ON reauth_token(user_id);

CREATE TABLE reauth_otp (
    user_id     uuid NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    purpose     text NOT NULL CHECK (purpose IN ('delete_account', 'change_email', 'change_password')),
    code_hash   text NOT NULL,
    attempts    integer NOT NULL DEFAULT 0,
    sent_at     timestamptz NOT NULL,
    expires_at  timestamptz NOT NULL,
    PRIMARY KEY (user_id, purpose)
);

INSERT INTO system_setting (setting_key, value, description) VALUES
 ('reauth.token_ttl_minutes', '5', 'ADR 0013: hạn của reauthToken (phút)'),
 ('reauth.otp_ttl_minutes', '5', 'ADR 0013: hạn của OTP xác thực lại gửi qua email (phút)'),
 ('reauth.otp_max_attempts', '5', 'ADR 0013: số lần nhập sai OTP trước khi huỷ mã'),
 ('reauth.otp_resend_seconds', '60', 'ADR 0013: khoảng chờ tối thiểu giữa hai lần gửi OTP (giây)')
ON CONFLICT (setting_key) DO NOTHING;
