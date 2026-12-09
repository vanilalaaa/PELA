-- Lô F (UC-27, UC-28, UC-31, SI-4)

-- 1. Chống gửi trùng: mỗi thông báo do job/sự kiện tạo có một khoá (vd daily_reminder:2026-12-03, friend_request:{id}).
ALTER TABLE notification ADD COLUMN dedupe_key varchar(100);
CREATE UNIQUE INDEX uq_notification_dedupe ON notification(user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;

-- 2. Cấu hình (MNT-3)
INSERT INTO system_setting (setting_key, value, description) VALUES
 ('notification.streak_at_risk_local_time', '"21:00"',
  'CI-2: từ giờ local này, learner có streak chưa học hôm nay nhận nhắc "sắp mất streak" (mỗi ngày tối đa 1 lần)'),
 ('settings.help', '{
   "vi": {"faqs": [
     {"question": "Sao (Star) được tính thế nào?", "answer": "Mỗi phiên học được 0–5 sao theo tỉ lệ đúng; Weekly Challenge tối đa 6 sao. Làm lại chỉ cộng phần tăng so với kết quả tốt nhất."},
     {"question": "Vì sao streak của tôi bị mất?", "answer": "Streak tăng khi bạn hoàn thành ít nhất một phiên học mỗi ngày theo giờ địa phương. Lỡ đúng một ngày thì có thể khôi phục trong số lượt cho phép mỗi tháng."},
     {"question": "Tôi có học được khi không có mạng không?", "answer": "Có. Lesson và Challenge làm được khi offline; kết quả được gửi lên khi có mạng trở lại."}
   ]},
   "en": {"faqs": [
     {"question": "How are Stars calculated?", "answer": "Each session earns 0–5 stars based on accuracy; Weekly Challenge earns up to 6. Replays only add the improvement over your best result."},
     {"question": "Why did I lose my streak?", "answer": "Your streak grows when you finish at least one session per local day. If you miss exactly one day you can restore it, within the monthly allowance."},
     {"question": "Can I study offline?", "answer": "Yes. Lessons and Challenges work offline; results are sent when you are back online."}
   ]}
 }', 'GET /settings/help: câu hỏi thường gặp theo ngôn ngữ (vi, en)'),
 ('settings.about', '{
   "termsUrl": null, "privacyUrl": null, "supportEmail": null,
   "vi": {"description": "PELA - ứng dụng học tiếng Anh cá nhân hoá theo khung CEFR. Đồ án SE121, UIT."},
   "en": {"description": "PELA - a personalised English learning app based on CEFR. SE121 project, UIT."}
 }', 'GET /settings/about: mô tả và liên kết điều khoản, chính sách (null = chưa có)')
ON CONFLICT (setting_key) DO NOTHING;
