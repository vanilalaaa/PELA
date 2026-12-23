-- V34: báo cho app biết bảng xếp hạng vừa được tính lại (UC-12 bước 3, Leaderboard.Refresh.Realtime).
--   Mỗi lần tính lại, backend ghi một dòng; app đăng ký sự kiện INSERT của bảng này qua Supabase Realtime rồi gọi lại
--   GET /v1/leaderboard. Bảng chỉ có mốc thời gian: dữ liệu xếp hạng không đi qua Realtime.

CREATE TABLE leaderboard_refresh (
    period_start date        NOT NULL,   -- thứ Hai của tuần xếp hạng (BR-12)
    computed_at  timestamptz NOT NULL,
    PRIMARY KEY (period_start, computed_at)
);

-- Người đã đăng nhập chỉ được đọc; chỉ backend ghi
ALTER TABLE leaderboard_refresh ENABLE ROW LEVEL SECURITY;
CREATE POLICY leaderboard_refresh_read ON leaderboard_refresh FOR SELECT TO authenticated USING (true);
REVOKE ALL ON leaderboard_refresh FROM anon, authenticated;
GRANT SELECT ON leaderboard_refresh TO authenticated;

-- Supabase tạo sẵn publication này cho Realtime
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE leaderboard_refresh;
  END IF;
END $$;
