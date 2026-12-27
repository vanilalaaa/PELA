-- V28: đồng bộ offline (UC-14, Offline.Sync, BR-13, BR-23, DI-2, DI-4; ADR 0014).

INSERT INTO system_setting (setting_key, value, description) VALUES
 ('sync.clock_skew_minutes', '5',
  'K36: độ lệch giờ thiết bị chấp nhận khi so completedAt với giờ server và mốc đồng bộ cuối'),
 ('sync.tombstone_retention_days', '90',
  'ADR 0014: số ngày giữ dấu xoá; cursor cũ hơn thì GET /sync/pull trả reset = true')
ON CONFLICT (setting_key) DO NOTHING;

-- 1. Nhật ký đồng bộ: mốc "thiết bị đã gửi hết" và phiên không được nối streak (K36). Không chứa nội dung bài viết.
ALTER TABLE sync_log
    ADD COLUMN records_received  int     NOT NULL DEFAULT 0 CHECK (records_received >= 0),
    ADD COLUMN has_more          boolean NOT NULL DEFAULT true,       -- dòng cũ: coi như chưa gửi hết, không làm mốc
    ADD COLUMN streak_exclusions jsonb   NOT NULL DEFAULT '[]'::jsonb; -- [{"sessionId","completedAt","baseline"}]
CREATE INDEX idx_sync_log_device ON sync_log(user_id, device_id, sync_started_at DESC);

-- 2. Mốc thay đổi: id transaction ghi dòng lần cuối. Cursor của pull là xmin của snapshot nên không sót bản ghi của
--    transaction commit muộn như khi so theo giờ.
CREATE FUNCTION sync_touch() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  NEW.sync_xid := pg_current_xact_id();
  RETURN NEW;
END $$;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['vocabulary','topic','lesson','lesson_vocab','lesson_progress','topic_progress',
        'review_card','listening_clip','writing_submission','streak','user_stats']
  LOOP
    -- pg_current_xact_id() là STABLE nên PostgreSQL chỉ lưu một giá trị chung cho dòng cũ, không ghi lại bảng
    EXECUTE format('ALTER TABLE %I ADD COLUMN sync_xid xid8 NOT NULL DEFAULT pg_current_xact_id()', t);
    -- Tên bắt đầu bằng trg_z để chạy sau trigger updated_at
    EXECUTE format('CREATE TRIGGER trg_z_sync_touch BEFORE UPDATE ON %I FOR EACH ROW
                    WHEN (OLD.* IS DISTINCT FROM NEW.*) EXECUTE FUNCTION sync_touch()', t);
  END LOOP;
END $$;

-- 3. Dấu xoá của dòng bị xoá hẳn. user_id NULL = nội dung chung.
CREATE TABLE sync_tombstone (
    entity     varchar(20) NOT NULL,                                  -- tên bảng trong GET /sync/pull
    entity_id  varchar(80) NOT NULL,
    user_id    uuid,                                                  -- không FK: tránh lỗi khi xoá cả tài khoản
    sync_xid   xid8 NOT NULL DEFAULT pg_current_xact_id(),
    deleted_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE NULLS NOT DISTINCT (entity, entity_id, user_id)
);
CREATE INDEX idx_sync_tombstone_user ON sync_tombstone(user_id);
CREATE INDEX idx_sync_tombstone_time ON sync_tombstone(deleted_at);
ALTER TABLE sync_tombstone ENABLE ROW LEVEL SECURITY;

-- TG_ARGV: entity, cột id (nhiều cột thì nối bằng ':'), cột chủ sở hữu ('' = nội dung chung)
CREATE FUNCTION sync_tombstone_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r     jsonb := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  row_id text := (SELECT string_agg(r ->> c, ':' ORDER BY n)
                  FROM unnest(string_to_array(TG_ARGV[1], ',')) WITH ORDINALITY AS k(c, n));
  owner uuid := CASE WHEN TG_ARGV[2] = '' THEN NULL ELSE (r ->> TG_ARGV[2])::uuid END;
BEGIN
  IF TG_OP = 'INSERT' THEN
    DELETE FROM sync_tombstone
    WHERE entity = TG_ARGV[0] AND entity_id = row_id AND user_id IS NOT DISTINCT FROM owner;
    RETURN NULL;
  END IF;
  -- Xoá cả tài khoản: không còn ai để đồng bộ
  IF owner IS NOT NULL AND NOT EXISTS (SELECT 1 FROM users WHERE user_id = owner) THEN
    RETURN NULL;
  END IF;
  INSERT INTO sync_tombstone (entity, entity_id, user_id) VALUES (TG_ARGV[0], row_id, owner)
  ON CONFLICT (entity, entity_id, user_id)
    DO UPDATE SET sync_xid = pg_current_xact_id(), deleted_at = now();
  RETURN NULL;
END $$;
REVOKE EXECUTE ON FUNCTION sync_tombstone_change() FROM PUBLIC;

CREATE TRIGGER trg_sync_tombstone AFTER INSERT OR DELETE ON vocabulary FOR EACH ROW
    EXECUTE FUNCTION sync_tombstone_change('vocabulary', 'vocab_id', 'owner_user_id');
CREATE TRIGGER trg_sync_tombstone AFTER INSERT OR DELETE ON topic FOR EACH ROW
    EXECUTE FUNCTION sync_tombstone_change('topic', 'topic_id', '');
CREATE TRIGGER trg_sync_tombstone AFTER INSERT OR DELETE ON lesson FOR EACH ROW
    EXECUTE FUNCTION sync_tombstone_change('lesson', 'lesson_id', '');
CREATE TRIGGER trg_sync_tombstone AFTER INSERT OR DELETE ON lesson_vocab FOR EACH ROW
    EXECUTE FUNCTION sync_tombstone_change('lessonVocab', 'lesson_id,vocab_id', '');
CREATE TRIGGER trg_sync_tombstone AFTER INSERT OR DELETE ON lesson_progress FOR EACH ROW
    EXECUTE FUNCTION sync_tombstone_change('lessonProgress', 'progress_id', 'user_id');
CREATE TRIGGER trg_sync_tombstone AFTER INSERT OR DELETE ON topic_progress FOR EACH ROW
    EXECUTE FUNCTION sync_tombstone_change('topicProgress', 'topic_id', 'user_id');
CREATE TRIGGER trg_sync_tombstone AFTER INSERT OR DELETE ON review_card FOR EACH ROW
    EXECUTE FUNCTION sync_tombstone_change('reviewCard', 'card_id', 'user_id');
CREATE TRIGGER trg_sync_tombstone AFTER INSERT OR DELETE ON listening_clip FOR EACH ROW
    EXECUTE FUNCTION sync_tombstone_change('listeningClip', 'clip_id', '');
CREATE TRIGGER trg_sync_tombstone AFTER INSERT OR DELETE ON writing_submission FOR EACH ROW
    EXECUTE FUNCTION sync_tombstone_change('writingDraft', 'submission_id', 'user_id');
