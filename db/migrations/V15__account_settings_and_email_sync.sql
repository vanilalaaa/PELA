-- V15: lô A - tài khoản (SRS 3.5 Profile.Edit, Account.Delete; UC-04; BR-32, BR-33; DI-3).

-- 1. Giới hạn ảnh đại diện (Profile.Edit.Avatar): JPG/PNG <= 5 MB, tự thu nhỏ.
INSERT INTO system_setting (setting_key, value, description) VALUES
 ('profile.avatar_max_bytes', '5242880', 'Profile.Edit.Avatar: dung lượng ảnh đại diện tối đa (byte) = 5 MB'),
 ('profile.avatar_max_px',    '512',     'Profile.Edit.Avatar: cạnh dài nhất sau khi thu nhỏ (px)'),
 ('profile.avatar_url_ttl_sec','3600',   'Thời hạn URL ký tạm của ảnh đại diện (bucket riêng tư avatars)')
ON CONFLICT (setting_key) DO NOTHING;

-- 2. Đổi email (Profile.Edit.Email): Supabase chỉ đổi auth.users.email sau khi người dùng bấm liên kết xác minh
--    gửi tới email mới. Đồng bộ bản sao users.email (BR-1) tại thời điểm đó.
CREATE OR REPLACE FUNCTION sync_auth_user_email() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email AND NEW.email IS NOT NULL THEN
    UPDATE public.users SET email = lower(NEW.email) WHERE user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_auth_user_email_changed AFTER UPDATE OF email ON auth.users
    FOR EACH ROW EXECUTE FUNCTION sync_auth_user_email();

-- 3. Job xoá hẳn tài khoản chờ xoá quá account.deletion_grace_days (BR-33, DI-3).
CREATE INDEX idx_users_pending_deletion ON users(deletion_requested_at) WHERE status = 'pending_deletion';

-- 4. Username duy nhất không phân biệt hoa thường (Friend.Search.Query); backend lưu chữ thường.
CREATE UNIQUE INDEX uq_users_username_lower ON users(lower(username)) WHERE username IS NOT NULL;
