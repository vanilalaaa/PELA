-- Auth.Recover: backend tự gửi email mã khôi phục (ADR 0016) nên tự giữ khoảng chờ và giới hạn số lần gửi.
INSERT INTO system_setting (setting_key, value, description) VALUES
 ('auth.password_reset_otp_ttl_minutes', '5', 'Auth.Recover.Expire: hạn của mã khôi phục ghi trong email (phút). Phải khớp Supabase Auth → Email OTP Expiration (300 giây), vì Supabase mới là nơi kiểm hạn'),
 ('auth.password_reset_resend_seconds', '60', 'Auth.Recover: khoảng chờ tối thiểu giữa hai lần xin mã khôi phục cho cùng một email (giây)'),
 ('auth.password_reset_max_per_hour', '5', 'Auth.Recover: số lần xin mã khôi phục tối đa mỗi giờ cho cùng một email')
ON CONFLICT (setting_key) DO NOTHING;
