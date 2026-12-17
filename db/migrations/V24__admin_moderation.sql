-- Lô 2 (ADR 0012, K21): tác vụ đồng bộ cấm/gỡ cấm phiên sang Supabase Auth khi lần gọi đầu lỗi; job thử lại có backoff.
CREATE TABLE auth_ban_sync (
    user_id          uuid PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    action           text NOT NULL CHECK (action IN ('ban', 'unban')),
    banned_until     timestamptz,
    attempts         integer NOT NULL DEFAULT 0,
    next_attempt_at  timestamptz NOT NULL,
    created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_auth_ban_sync_due ON auth_ban_sync(next_attempt_at);

CREATE INDEX IF NOT EXISTS idx_user_report_reporter ON user_report(reporter_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_app_report_filters ON app_report(category, source, created_at DESC);
