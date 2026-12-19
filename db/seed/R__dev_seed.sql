-- R__dev_seed.sql — dữ liệu mẫu cho môi trường dev. Chỉ nạp ở profile dev
-- (application-dev.yml thêm filesystem:../db/seed vào spring.flyway.locations).
--
-- Migration lặp lại (R__) của Flyway: không chiếm số version, chạy sau mọi migration V
-- và chạy lại mỗi khi nội dung file đổi. Mọi lệnh phải chạy lại được: ON CONFLICT DO NOTHING.
-- Id cố định để tham chiếu chéo ổn định giữa các lần chạy.
-- Không có dữ liệu cá nhân thật. system_setting, badge, prompt_template đã có trong V1/V3.
--

-- ---------------------------------------------------------------------
-- 0. Admin giả làm chủ nội dung seed (question_bank.created_by NOT NULL).
--    Không có mật khẩu nên không đăng nhập được. Trigger trg_auth_user_created (V1) tạo public.users.
-- ---------------------------------------------------------------------
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
 ('ad000000-0000-4000-8000-000000000001', 'seed-admin@pela.local', '{"full_name":"PELA Seed Admin"}')
ON CONFLICT DO NOTHING;

UPDATE users SET role = 'admin', status = 'active'
WHERE user_id = 'ad000000-0000-4000-8000-000000000001' AND (role <> 'admin' OR status <> 'active');

-- ---------------------------------------------------------------------
-- 1. Khảo sát định hướng (UC-02) và luật ánh xạ (AS-3): có sẵn trong V16 (5 câu theo learner_profile).
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 2. Lộ trình: A1 3 topic, A2 3 topic, B1 1 topic (Level-Up A2->B1, AS-12). Mỗi topic >= 24 từ
--    để Final Test rút được 20 câu theo luật (BR-20; topic_final_test_pool không dùng ở R1.0).
--    Travel A2 / Work B1: 2 lesson x 10 từ + lesson 3 x 8 từ; topic mới: 3 lesson x 8 từ.
--    Tên topic khớp kho Writing/Listening (Daily Life, Travel, Work, Technology).
-- ---------------------------------------------------------------------
INSERT INTO topic (topic_id, cefr_level, name, order_index, status) VALUES
 ('70000000-0000-4000-8000-000000000001', 'A2', 'Travel', 1, 'published'),
 ('70000000-0000-4000-8000-000000000002', 'B1', 'Work',   1, 'published'),
 ('70000000-0000-4000-8000-000000000003', 'A1', 'Daily Life', 1, 'published'),
 ('70000000-0000-4000-8000-000000000004', 'A1', 'Work',       2, 'published'),
 ('70000000-0000-4000-8000-000000000005', 'A1', 'Technology', 3, 'published'),
 ('70000000-0000-4000-8000-000000000006', 'A2', 'Daily Life', 2, 'published'),
 ('70000000-0000-4000-8000-000000000007', 'A2', 'Technology', 3, 'published')
ON CONFLICT DO NOTHING;

INSERT INTO lesson (lesson_id, topic_id, order_index, new_word_count, status)
SELECT l.lesson_id::uuid, l.topic_id::uuid, l.order_index, l.new_word_count, 'published'
FROM (VALUES
 ('1e550000-0000-4000-8000-000000000011', '70000000-0000-4000-8000-000000000001', 1, 10),
 ('1e550000-0000-4000-8000-000000000012', '70000000-0000-4000-8000-000000000001', 2, 10),
 ('1e550000-0000-4000-8000-000000000021', '70000000-0000-4000-8000-000000000002', 1, 10),
 ('1e550000-0000-4000-8000-000000000022', '70000000-0000-4000-8000-000000000002', 2, 10),
 ('1e550000-0000-4000-8000-000000000013', '70000000-0000-4000-8000-000000000001', 3, 8),
 ('1e550000-0000-4000-8000-000000000023', '70000000-0000-4000-8000-000000000002', 3, 8),
 ('1e550000-0000-4000-8000-000000000031', '70000000-0000-4000-8000-000000000003', 1, 8),
 ('1e550000-0000-4000-8000-000000000032', '70000000-0000-4000-8000-000000000003', 2, 8),
 ('1e550000-0000-4000-8000-000000000033', '70000000-0000-4000-8000-000000000003', 3, 8),
 ('1e550000-0000-4000-8000-000000000041', '70000000-0000-4000-8000-000000000004', 1, 8),
 ('1e550000-0000-4000-8000-000000000042', '70000000-0000-4000-8000-000000000004', 2, 8),
 ('1e550000-0000-4000-8000-000000000043', '70000000-0000-4000-8000-000000000004', 3, 8),
 ('1e550000-0000-4000-8000-000000000051', '70000000-0000-4000-8000-000000000005', 1, 8),
 ('1e550000-0000-4000-8000-000000000052', '70000000-0000-4000-8000-000000000005', 2, 8),
 ('1e550000-0000-4000-8000-000000000053', '70000000-0000-4000-8000-000000000005', 3, 8),
 ('1e550000-0000-4000-8000-000000000061', '70000000-0000-4000-8000-000000000006', 1, 8),
 ('1e550000-0000-4000-8000-000000000062', '70000000-0000-4000-8000-000000000006', 2, 8),
 ('1e550000-0000-4000-8000-000000000063', '70000000-0000-4000-8000-000000000006', 3, 8),
 ('1e550000-0000-4000-8000-000000000071', '70000000-0000-4000-8000-000000000007', 1, 8),
 ('1e550000-0000-4000-8000-000000000072', '70000000-0000-4000-8000-000000000007', 2, 8),
 ('1e550000-0000-4000-8000-000000000073', '70000000-0000-4000-8000-000000000007', 3, 8)
) AS l(lesson_id, topic_id, order_index, new_word_count)
WHERE EXISTS (SELECT 1 FROM topic t WHERE t.topic_id = l.topic_id::uuid)
ON CONFLICT DO NOTHING;

-- Từ vựng kho chung (source = 'curated'); cột lesson là lesson_id để gắn ở bước sau
CREATE TEMP TABLE seed_vocab (
    lesson_id uuid, word text, part_of_speech text, meaning text,
    example_sentence text, example_meaning text, topic text, cefr_level text, ipa text
) ON COMMIT DROP;

INSERT INTO seed_vocab (lesson_id, word, part_of_speech, meaning, example_sentence, example_meaning, topic, cefr_level) VALUES
 -- Travel A2 - lesson 1
 ('1e550000-0000-4000-8000-000000000011','passport','noun','hộ chiếu','Please show your passport at the gate.','Vui lòng xuất trình hộ chiếu ở cổng.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000011','ticket','noun','vé','I bought a train ticket online.','Tôi đã mua vé tàu trên mạng.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000011','luggage','noun','hành lý','My luggage is too heavy.','Hành lý của tôi quá nặng.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000011','hotel','noun','khách sạn','We stayed at a small hotel near the beach.','Chúng tôi ở một khách sạn nhỏ gần bãi biển.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000011','airport','noun','sân bay','The airport is far from the city centre.','Sân bay ở xa trung tâm thành phố.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000011','map','noun','bản đồ','Can you show me on the map?','Bạn chỉ cho tôi trên bản đồ được không?','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000011','tourist','noun','khách du lịch','The museum is full of tourists in summer.','Bảo tàng đông khách du lịch vào mùa hè.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000011','journey','noun','chuyến đi','The journey takes three hours.','Chuyến đi mất ba tiếng.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000011','reservation','noun','sự đặt chỗ','I have a reservation for two nights.','Tôi đã đặt phòng hai đêm.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000011','platform','noun','sân ga','The train leaves from platform 4.','Tàu khởi hành từ sân ga số 4.','Travel','A2'),
 -- Travel A2 - lesson 2
 ('1e550000-0000-4000-8000-000000000012','departure','noun','sự khởi hành','Check the departure time on the board.','Hãy xem giờ khởi hành trên bảng.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000012','arrival','noun','sự đến nơi','Our arrival was delayed by the rain.','Việc chúng tôi đến nơi bị trễ vì mưa.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000012','souvenir','noun','quà lưu niệm','She bought a souvenir for her mother.','Cô ấy mua quà lưu niệm cho mẹ.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000012','guide','noun','hướng dẫn viên','Our guide speaks three languages.','Hướng dẫn viên của chúng tôi nói ba thứ tiếng.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000012','delay','noun','sự chậm trễ','There is a two-hour delay.','Có sự chậm trễ hai tiếng.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000012','customs','noun','hải quan','We went through customs quickly.','Chúng tôi qua hải quan rất nhanh.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000012','backpack','noun','ba lô','I carry everything in my backpack.','Tôi mang mọi thứ trong ba lô.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000012','sightseeing','noun','tham quan','We went sightseeing in the old town.','Chúng tôi đi tham quan phố cổ.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000012','destination','noun','điểm đến','Paris is a popular destination.','Paris là điểm đến được ưa chuộng.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000012','boarding pass','noun','thẻ lên máy bay','Keep your boarding pass ready.','Hãy chuẩn bị sẵn thẻ lên máy bay.','Travel','A2'),
 -- Work B1 - lesson 1
 ('1e550000-0000-4000-8000-000000000021','colleague','noun','đồng nghiệp','My colleague helped me finish the report.','Đồng nghiệp đã giúp tôi hoàn thành báo cáo.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000021','deadline','noun','hạn chót','The deadline for this project is Friday.','Hạn chót của dự án này là thứ Sáu.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000021','meeting','noun','cuộc họp','We have a team meeting every Monday.','Nhóm chúng tôi họp vào mỗi thứ Hai.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000021','salary','noun','tiền lương','She asked for a higher salary.','Cô ấy đề nghị mức lương cao hơn.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000021','promotion','noun','sự thăng chức','He got a promotion last year.','Anh ấy được thăng chức năm ngoái.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000021','interview','noun','buổi phỏng vấn','I have a job interview tomorrow.','Ngày mai tôi có buổi phỏng vấn xin việc.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000021','schedule','noun','lịch trình','My schedule is very busy this week.','Lịch trình tuần này của tôi rất bận.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000021','task','noun','nhiệm vụ','This task should take one hour.','Nhiệm vụ này mất khoảng một giờ.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000021','manager','noun','quản lý','Please send the file to your manager.','Hãy gửi tệp cho quản lý của bạn.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000021','experience','noun','kinh nghiệm','She has five years of experience in sales.','Cô ấy có năm năm kinh nghiệm bán hàng.','Work','B1'),
 -- Work B1 - lesson 2
 ('1e550000-0000-4000-8000-000000000022','responsibility','noun','trách nhiệm','Training new staff is my responsibility.','Đào tạo nhân viên mới là trách nhiệm của tôi.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000022','contract','noun','hợp đồng','Read the contract before you sign it.','Hãy đọc hợp đồng trước khi ký.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000022','overtime','noun','làm thêm giờ','We worked overtime to finish on time.','Chúng tôi làm thêm giờ để kịp tiến độ.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000022','department','noun','phòng ban','He works in the marketing department.','Anh ấy làm ở phòng marketing.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000022','report','noun','báo cáo','The monthly report is ready.','Báo cáo tháng đã sẵn sàng.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000022','apply','verb','nộp đơn','I want to apply for this position.','Tôi muốn nộp đơn vào vị trí này.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000022','resign','verb','từ chức','She decided to resign from her job.','Cô ấy quyết định nghỉ việc.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000022','skill','noun','kỹ năng','Communication is an important skill.','Giao tiếp là một kỹ năng quan trọng.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000022','career','noun','sự nghiệp','He started his career as a teacher.','Anh ấy bắt đầu sự nghiệp là giáo viên.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000022','achievement','noun','thành tựu','Winning the award was a great achievement.','Giành giải thưởng là một thành tựu lớn.','Work','B1');

-- Từ mới có IPA (P10). Cột ipa của 40 từ cũ được điền ở lệnh UPDATE sau INSERT vocabulary.
INSERT INTO seed_vocab (lesson_id, word, part_of_speech, ipa, meaning, example_sentence, example_meaning, topic, cefr_level) VALUES
 -- Travel A2 - lesson 3
 ('1e550000-0000-4000-8000-000000000013','suitcase','noun','/ˈsuːtkeɪs/','va li','My suitcase is blue.','Va li của tôi màu xanh.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000013','passenger','noun','/ˈpæsɪndʒə(r)/','hành khách','All passengers must wear a seat belt.','Mọi hành khách phải thắt dây an toàn.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000013','flight','noun','/flaɪt/','chuyến bay','Our flight leaves at nine.','Chuyến bay của chúng tôi cất cánh lúc chín giờ.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000013','visa','noun','/ˈviːzə/','thị thực','You need a visa to visit that country.','Bạn cần thị thực để đến nước đó.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000013','currency','noun','/ˈkʌrənsi/','tiền tệ','What is the local currency?','Tiền tệ ở đây là gì?','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000013','trip','noun','/trɪp/','chuyến đi ngắn','We had a great trip to Da Lat.','Chúng tôi có chuyến đi Đà Lạt rất vui.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000013','abroad','adverb','/əˈbrɔːd/','ở nước ngoài','She wants to study abroad.','Cô ấy muốn du học nước ngoài.','Travel','A2'),
 ('1e550000-0000-4000-8000-000000000013','return','verb','/rɪˈtɜːn/','trở về','We will return home on Sunday.','Chúng tôi sẽ về nhà vào Chủ nhật.','Travel','A2'),
 -- Work B1 - lesson 3
 ('1e550000-0000-4000-8000-000000000023','employee','noun','/ɪmˈplɔɪiː/','nhân viên','The company has fifty employees.','Công ty có năm mươi nhân viên.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000023','employer','noun','/ɪmˈplɔɪə(r)/','người sử dụng lao động','My employer pays for my training.','Công ty trả tiền đào tạo cho tôi.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000023','client','noun','/ˈklaɪənt/','khách hàng','We are meeting a new client today.','Hôm nay chúng tôi gặp một khách hàng mới.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000023','project','noun','/ˈprɒdʒekt/','dự án','The project will finish in May.','Dự án sẽ kết thúc vào tháng Năm.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000023','negotiate','verb','/nɪˈɡəʊʃieɪt/','đàm phán','They negotiated a better price.','Họ đã đàm phán được giá tốt hơn.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000023','candidate','noun','/ˈkændɪdət/','ứng viên','There are ten candidates for the job.','Có mười ứng viên cho công việc này.','Work','B1'),
 ('1e550000-0000-4000-8000-000000000023','qualification','noun','/ˌkwɒlɪfɪˈkeɪʃn/','bằng cấp','What qualifications do you have?','Bạn có những bằng cấp gì?','Work','B1'),
 ('1e550000-0000-4000-8000-000000000023','feedback','noun','/ˈfiːdbæk/','phản hồi','My manager gave me useful feedback.','Quản lý đã cho tôi phản hồi hữu ích.','Work','B1'),
 -- Daily Life A1 - lesson 1
 ('1e550000-0000-4000-8000-000000000031','mother','noun','/ˈmʌðə(r)/','mẹ','My mother is a teacher.','Mẹ tôi là giáo viên.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000031','father','noun','/ˈfɑːðə(r)/','bố','My father cooks dinner.','Bố tôi nấu bữa tối.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000031','brother','noun','/ˈbrʌðə(r)/','anh/em trai','I have one brother.','Tôi có một anh trai.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000031','sister','noun','/ˈsɪstə(r)/','chị/em gái','My sister is ten years old.','Em gái tôi mười tuổi.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000031','house','noun','/haʊs/','ngôi nhà','Our house is small.','Nhà chúng tôi nhỏ.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000031','kitchen','noun','/ˈkɪtʃɪn/','nhà bếp','The kitchen is clean.','Nhà bếp sạch sẽ.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000031','bedroom','noun','/ˈbedruːm/','phòng ngủ','My bedroom has a big window.','Phòng ngủ của tôi có cửa sổ lớn.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000031','breakfast','noun','/ˈbrekfəst/','bữa sáng','I eat breakfast at seven.','Tôi ăn sáng lúc bảy giờ.','Daily Life','A1'),
 -- Daily Life A1 - lesson 2
 ('1e550000-0000-4000-8000-000000000032','lunch','noun','/lʌntʃ/','bữa trưa','We have lunch at school.','Chúng tôi ăn trưa ở trường.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000032','dinner','noun','/ˈdɪnə(r)/','bữa tối','Dinner is ready.','Bữa tối đã xong.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000032','water','noun','/ˈwɔːtə(r)/','nước','Can I have some water?','Cho tôi xin ít nước được không?','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000032','bread','noun','/bred/','bánh mì','I buy bread every morning.','Sáng nào tôi cũng mua bánh mì.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000032','rice','noun','/raɪs/','cơm, gạo','We eat rice every day.','Chúng tôi ăn cơm mỗi ngày.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000032','apple','noun','/ˈæpl/','quả táo','This apple is sweet.','Quả táo này ngọt.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000032','milk','noun','/mɪlk/','sữa','The baby drinks milk.','Em bé uống sữa.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000032','coffee','noun','/ˈkɒfi/','cà phê','My father drinks coffee.','Bố tôi uống cà phê.','Daily Life','A1'),
 -- Daily Life A1 - lesson 3
 ('1e550000-0000-4000-8000-000000000033','wake up','verb','/weɪk ʌp/','thức dậy','I wake up at six.','Tôi thức dậy lúc sáu giờ.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000033','sleep','verb','/sliːp/','ngủ','I sleep eight hours a night.','Tôi ngủ tám tiếng mỗi đêm.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000033','wash','verb','/wɒʃ/','rửa, giặt','Wash your hands before dinner.','Rửa tay trước bữa tối.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000033','cook','verb','/kʊk/','nấu ăn','My mother cooks very well.','Mẹ tôi nấu ăn rất ngon.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000033','clean','verb','/kliːn/','dọn dẹp','I clean my room on Sunday.','Tôi dọn phòng vào Chủ nhật.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000033','shower','noun','/ˈʃaʊə(r)/','vòi sen, tắm vòi sen','I take a shower every evening.','Tối nào tôi cũng tắm.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000033','morning','noun','/ˈmɔːnɪŋ/','buổi sáng','I go to school in the morning.','Tôi đi học vào buổi sáng.','Daily Life','A1'),
 ('1e550000-0000-4000-8000-000000000033','evening','noun','/ˈiːvnɪŋ/','buổi tối','We watch TV in the evening.','Chúng tôi xem TV vào buổi tối.','Daily Life','A1'),
 -- Work A1 - lesson 1
 ('1e550000-0000-4000-8000-000000000041','teacher','noun','/ˈtiːtʃə(r)/','giáo viên','Our teacher is very kind.','Cô giáo của chúng tôi rất hiền.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000041','student','noun','/ˈstjuːdnt/','học sinh, sinh viên','He is a good student.','Cậu ấy là học sinh giỏi.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000041','school','noun','/skuːl/','trường học','My school is near my house.','Trường tôi gần nhà.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000041','class','noun','/klɑːs/','lớp học','There are thirty students in my class.','Lớp tôi có ba mươi học sinh.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000041','book','noun','/bʊk/','quyển sách','Open your book, please.','Mời các em mở sách.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000041','pen','noun','/pen/','bút mực','Can I borrow your pen?','Cho tôi mượn bút được không?','Work','A1'),
 ('1e550000-0000-4000-8000-000000000041','desk','noun','/desk/','bàn học, bàn làm việc','My desk is next to the window.','Bàn của tôi cạnh cửa sổ.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000041','homework','noun','/ˈhəʊmwɜːk/','bài tập về nhà','I do my homework after dinner.','Tôi làm bài tập sau bữa tối.','Work','A1'),
 -- Work A1 - lesson 2
 ('1e550000-0000-4000-8000-000000000042','office','noun','/ˈɒfɪs/','văn phòng','She works in an office.','Cô ấy làm việc ở văn phòng.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000042','job','noun','/dʒɒb/','công việc','I like my job.','Tôi thích công việc của mình.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000042','worker','noun','/ˈwɜːkə(r)/','công nhân, người lao động','The workers start at eight.','Công nhân bắt đầu làm lúc tám giờ.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000042','doctor','noun','/ˈdɒktə(r)/','bác sĩ','The doctor is in the hospital.','Bác sĩ đang ở bệnh viện.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000042','nurse','noun','/nɜːs/','y tá','My aunt is a nurse.','Dì tôi là y tá.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000042','farmer','noun','/ˈfɑːmə(r)/','nông dân','The farmer grows rice.','Người nông dân trồng lúa.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000042','driver','noun','/ˈdraɪvə(r)/','tài xế','The bus driver is friendly.','Bác tài xế xe buýt rất thân thiện.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000042','police officer','noun','/pəˈliːs ˌɒfɪsə(r)/','cảnh sát','The police officer helped me.','Chú cảnh sát đã giúp tôi.','Work','A1'),
 -- Work A1 - lesson 3
 ('1e550000-0000-4000-8000-000000000043','work','verb','/wɜːk/','làm việc','I work from Monday to Friday.','Tôi làm việc từ thứ Hai đến thứ Sáu.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000043','study','verb','/ˈstʌdi/','học','I study English every day.','Tôi học tiếng Anh mỗi ngày.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000043','write','verb','/raɪt/','viết','Please write your name here.','Vui lòng viết tên ở đây.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000043','read','verb','/riːd/','đọc','I read a book before bed.','Tôi đọc sách trước khi ngủ.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000043','listen','verb','/ˈlɪsn/','nghe','Listen to the teacher.','Hãy nghe cô giáo.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000043','speak','verb','/spiːk/','nói','Can you speak English?','Bạn nói được tiếng Anh không?','Work','A1'),
 ('1e550000-0000-4000-8000-000000000043','learn','verb','/lɜːn/','học, học hỏi','We learn new words every week.','Chúng tôi học từ mới mỗi tuần.','Work','A1'),
 ('1e550000-0000-4000-8000-000000000043','help','verb','/help/','giúp đỡ','Can you help me, please?','Bạn giúp tôi được không?','Work','A1'),
 -- Technology A1 - lesson 1
 ('1e550000-0000-4000-8000-000000000051','phone','noun','/fəʊn/','điện thoại','My phone is new.','Điện thoại của tôi mới.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000051','computer','noun','/kəmˈpjuːtə(r)/','máy tính','I use a computer at work.','Tôi dùng máy tính ở chỗ làm.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000051','internet','noun','/ˈɪntənet/','mạng internet','The internet is slow today.','Hôm nay mạng chậm.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000051','email','noun','/ˈiːmeɪl/','thư điện tử','I got an email from my friend.','Tôi nhận được email của bạn.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000051','message','noun','/ˈmesɪdʒ/','tin nhắn','Send me a message later.','Lát nữa nhắn tin cho tôi nhé.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000051','camera','noun','/ˈkæmərə/','máy ảnh','This camera takes good photos.','Máy ảnh này chụp đẹp.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000051','screen','noun','/skriːn/','màn hình','The screen is too small.','Màn hình nhỏ quá.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000051','keyboard','noun','/ˈkiːbɔːd/','bàn phím','My keyboard is black.','Bàn phím của tôi màu đen.','Technology','A1'),
 -- Technology A1 - lesson 2
 ('1e550000-0000-4000-8000-000000000052','password','noun','/ˈpɑːswɜːd/','mật khẩu','Do not share your password.','Đừng chia sẻ mật khẩu của bạn.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000052','website','noun','/ˈwebsaɪt/','trang web','This website is useful.','Trang web này hữu ích.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000052','video','noun','/ˈvɪdiəʊ/','video','We watched a funny video.','Chúng tôi xem một video vui.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000052','game','noun','/ɡeɪm/','trò chơi','He plays a game on his phone.','Cậu ấy chơi trò chơi trên điện thoại.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000052','music','noun','/ˈmjuːzɪk/','âm nhạc','I listen to music on the bus.','Tôi nghe nhạc trên xe buýt.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000052','photo','noun','/ˈfəʊtəʊ/','bức ảnh','Can I take a photo?','Tôi chụp ảnh được không?','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000052','battery','noun','/ˈbætri/','pin','My battery is low.','Pin của tôi sắp hết.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000052','charger','noun','/ˈtʃɑːdʒə(r)/','bộ sạc','I forgot my charger at home.','Tôi để quên bộ sạc ở nhà.','Technology','A1'),
 -- Technology A1 - lesson 3
 ('1e550000-0000-4000-8000-000000000053','click','verb','/klɪk/','nhấp chuột','Click the blue button.','Hãy nhấp vào nút màu xanh.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000053','call','verb','/kɔːl/','gọi điện','I will call you tonight.','Tối nay tôi sẽ gọi cho bạn.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000053','download','verb','/ˌdaʊnˈləʊd/','tải xuống','Download the app for free.','Tải ứng dụng miễn phí.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000053','type','verb','/taɪp/','gõ phím','Type your name in the box.','Gõ tên bạn vào ô.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000053','search','verb','/sɜːtʃ/','tìm kiếm','Search for the word online.','Tìm từ đó trên mạng.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000053','send','verb','/send/','gửi','Send the photo to me.','Gửi ảnh cho tôi nhé.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000053','open','verb','/ˈəʊpən/','mở','Open the file, please.','Vui lòng mở tệp.','Technology','A1'),
 ('1e550000-0000-4000-8000-000000000053','close','verb','/kləʊz/','đóng','Close the window when you finish.','Đóng cửa sổ khi bạn xong.','Technology','A1'),
 -- Daily Life A2 - lesson 1
 ('1e550000-0000-4000-8000-000000000061','neighbour','noun','/ˈneɪbə(r)/','hàng xóm','Our neighbour has a big dog.','Hàng xóm của chúng tôi có con chó to.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000061','apartment','noun','/əˈpɑːtmənt/','căn hộ','They live in an apartment downtown.','Họ sống ở một căn hộ trong trung tâm.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000061','furniture','noun','/ˈfɜːnɪtʃə(r)/','đồ nội thất','We bought new furniture.','Chúng tôi mua đồ nội thất mới.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000061','laundry','noun','/ˈlɔːndri/','đồ giặt','I do the laundry on Saturday.','Tôi giặt đồ vào thứ Bảy.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000061','grocery','noun','/ˈɡrəʊsəri/','cửa hàng tạp hoá','There is a grocery near my home.','Gần nhà tôi có cửa hàng tạp hoá.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000061','recipe','noun','/ˈresəpi/','công thức nấu ăn','This recipe is easy.','Công thức này dễ.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000061','appointment','noun','/əˈpɔɪntmənt/','cuộc hẹn','I have a dentist appointment at three.','Tôi có hẹn nha sĩ lúc ba giờ.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000061','routine','noun','/ruːˈtiːn/','thói quen hằng ngày','Exercise is part of my routine.','Tập thể dục là một phần thói quen của tôi.','Daily Life','A2'),
 -- Daily Life A2 - lesson 2
 ('1e550000-0000-4000-8000-000000000062','healthy','adjective','/ˈhelθi/','khoẻ mạnh, lành mạnh','Vegetables are healthy.','Rau củ tốt cho sức khoẻ.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000062','exercise','noun','/ˈeksəsaɪz/','sự tập thể dục','Exercise makes me feel good.','Tập thể dục giúp tôi thấy dễ chịu.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000062','habit','noun','/ˈhæbɪt/','thói quen','Reading is a good habit.','Đọc sách là thói quen tốt.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000062','hobby','noun','/ˈhɒbi/','sở thích','My hobby is painting.','Sở thích của tôi là vẽ tranh.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000062','weekend','noun','/ˌwiːkˈend/','cuối tuần','What do you do at the weekend?','Cuối tuần bạn làm gì?','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000062','invitation','noun','/ˌɪnvɪˈteɪʃn/','lời mời','Thank you for the invitation.','Cảm ơn lời mời của bạn.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000062','celebrate','verb','/ˈselɪbreɪt/','ăn mừng','We celebrate Tet with our family.','Chúng tôi đón Tết cùng gia đình.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000062','relax','verb','/rɪˈlæks/','thư giãn','I relax by listening to music.','Tôi thư giãn bằng cách nghe nhạc.','Daily Life','A2'),
 -- Daily Life A2 - lesson 3
 ('1e550000-0000-4000-8000-000000000063','borrow','verb','/ˈbɒrəʊ/','mượn','Can I borrow your umbrella?','Cho tôi mượn ô được không?','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000063','lend','verb','/lend/','cho mượn','She lent me her bike.','Cô ấy cho tôi mượn xe đạp.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000063','repair','verb','/rɪˈpeə(r)/','sửa chữa','He repaired the broken chair.','Anh ấy sửa cái ghế bị gãy.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000063','tidy','verb','/ˈtaɪdi/','dọn gọn','Please tidy your desk.','Hãy dọn gọn bàn của bạn.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000063','arrange','verb','/əˈreɪndʒ/','sắp xếp','We arranged a meeting for Friday.','Chúng tôi sắp xếp một buổi gặp vào thứ Sáu.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000063','prefer','verb','/prɪˈfɜː(r)/','thích hơn','I prefer tea to coffee.','Tôi thích trà hơn cà phê.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000063','forget','verb','/fəˈɡet/','quên','Do not forget your keys.','Đừng quên chìa khoá.','Daily Life','A2'),
 ('1e550000-0000-4000-8000-000000000063','remember','verb','/rɪˈmembə(r)/','nhớ','I remember his name.','Tôi nhớ tên anh ấy.','Daily Life','A2'),
 -- Technology A2 - lesson 1
 ('1e550000-0000-4000-8000-000000000071','laptop','noun','/ˈlæptɒp/','máy tính xách tay','I take my laptop to class.','Tôi mang máy tính xách tay đến lớp.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000071','tablet','noun','/ˈtæblət/','máy tính bảng','My son reads books on a tablet.','Con trai tôi đọc sách trên máy tính bảng.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000071','app','noun','/æp/','ứng dụng','This app helps me learn English.','Ứng dụng này giúp tôi học tiếng Anh.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000071','account','noun','/əˈkaʊnt/','tài khoản','Create an account to start.','Tạo tài khoản để bắt đầu.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000071','update','noun','/ˈʌpdeɪt/','bản cập nhật','A new update is available.','Đã có bản cập nhật mới.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000071','Wi-Fi','noun','/ˈwaɪ faɪ/','mạng không dây','Is there free Wi-Fi here?','Ở đây có Wi-Fi miễn phí không?','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000071','printer','noun','/ˈprɪntə(r)/','máy in','The printer is out of paper.','Máy in hết giấy.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000071','headphones','noun','/ˈhedfəʊnz/','tai nghe','I wear headphones on the train.','Tôi đeo tai nghe trên tàu.','Technology','A2'),
 -- Technology A2 - lesson 2
 ('1e550000-0000-4000-8000-000000000072','online','adverb','/ˌɒnˈlaɪn/','trực tuyến','I buy clothes online.','Tôi mua quần áo trên mạng.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000072','offline','adverb','/ˌɒfˈlaɪn/','ngoại tuyến','You can study offline.','Bạn có thể học khi không có mạng.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000072','upload','verb','/ˌʌpˈləʊd/','tải lên','Upload your photo here.','Tải ảnh của bạn lên đây.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000072','delete','verb','/dɪˈliːt/','xoá','I deleted the old messages.','Tôi đã xoá tin nhắn cũ.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000072','save','verb','/seɪv/','lưu','Save the file before you close it.','Lưu tệp trước khi đóng.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000072','install','verb','/ɪnˈstɔːl/','cài đặt','Install the app on your phone.','Cài ứng dụng lên điện thoại của bạn.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000072','share','verb','/ʃeə(r)/','chia sẻ','Share the link with your friends.','Chia sẻ đường dẫn với bạn bè.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000072','connect','verb','/kəˈnekt/','kết nối','Connect your phone to the Wi-Fi.','Kết nối điện thoại với Wi-Fi.','Technology','A2'),
 -- Technology A2 - lesson 3
 ('1e550000-0000-4000-8000-000000000073','social media','noun','/ˌsəʊʃl ˈmiːdiə/','mạng xã hội','She spends an hour on social media.','Cô ấy dành một tiếng cho mạng xã hội.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000073','notification','noun','/ˌnəʊtɪfɪˈkeɪʃn/','thông báo','Turn off the notifications at night.','Tắt thông báo vào ban đêm.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000073','profile','noun','/ˈprəʊfaɪl/','hồ sơ','Add a photo to your profile.','Thêm ảnh vào hồ sơ của bạn.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000073','settings','noun','/ˈsetɪŋz/','phần cài đặt','Change the language in settings.','Đổi ngôn ngữ trong phần cài đặt.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000073','storage','noun','/ˈstɔːrɪdʒ/','bộ nhớ lưu trữ','My phone has no storage left.','Điện thoại tôi hết bộ nhớ.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000073','device','noun','/dɪˈvaɪs/','thiết bị','You can log in on two devices.','Bạn có thể đăng nhập trên hai thiết bị.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000073','screenshot','noun','/ˈskriːnʃɒt/','ảnh chụp màn hình','Send me a screenshot of the error.','Gửi tôi ảnh chụp màn hình lỗi.','Technology','A2'),
 ('1e550000-0000-4000-8000-000000000073','link','noun','/lɪŋk/','đường dẫn','Click the link in the email.','Nhấp vào đường dẫn trong email.','Technology','A2');

INSERT INTO vocabulary (word, meaning, part_of_speech, ipa, example_sentence, example_meaning, topic, cefr_level, source)
SELECT word, meaning, part_of_speech, ipa, example_sentence, example_meaning, topic, cefr_level, 'curated'
FROM seed_vocab
ON CONFLICT DO NOTHING;

-- IPA cho 40 từ có từ trước P10 (chỉ điền khi còn trống, chạy lại không đổi gì)
UPDATE vocabulary v SET ipa = i.ipa
FROM (VALUES
 ('passport','/ˈpɑːspɔːt/'), ('ticket','/ˈtɪkɪt/'), ('luggage','/ˈlʌɡɪdʒ/'), ('hotel','/həʊˈtel/'),
 ('airport','/ˈeəpɔːt/'), ('map','/mæp/'), ('tourist','/ˈtʊərɪst/'), ('journey','/ˈdʒɜːni/'),
 ('reservation','/ˌrezəˈveɪʃn/'), ('platform','/ˈplætfɔːm/'), ('departure','/dɪˈpɑːtʃə(r)/'), ('arrival','/əˈraɪvl/'),
 ('souvenir','/ˌsuːvəˈnɪə(r)/'), ('guide','/ɡaɪd/'), ('delay','/dɪˈleɪ/'), ('customs','/ˈkʌstəmz/'),
 ('backpack','/ˈbækpæk/'), ('sightseeing','/ˈsaɪtsiːɪŋ/'), ('destination','/ˌdestɪˈneɪʃn/'), ('boarding pass','/ˈbɔːdɪŋ pɑːs/'),
 ('colleague','/ˈkɒliːɡ/'), ('deadline','/ˈdedlaɪn/'), ('meeting','/ˈmiːtɪŋ/'), ('salary','/ˈsæləri/'),
 ('promotion','/prəˈməʊʃn/'), ('interview','/ˈɪntəvjuː/'), ('schedule','/ˈʃedjuːl/'), ('task','/tɑːsk/'),
 ('manager','/ˈmænɪdʒə(r)/'), ('experience','/ɪkˈspɪəriəns/'), ('responsibility','/rɪˌspɒnsəˈbɪləti/'), ('contract','/ˈkɒntrækt/'),
 ('overtime','/ˈəʊvətaɪm/'), ('department','/dɪˈpɑːtmənt/'), ('report','/rɪˈpɔːt/'), ('apply','/əˈplaɪ/'),
 ('resign','/rɪˈzaɪn/'), ('skill','/skɪl/'), ('career','/kəˈrɪə(r)/'), ('achievement','/əˈtʃiːvmənt/')
) AS i(word, ipa)
WHERE lower(v.word) = i.word AND v.owner_user_id IS NULL AND v.ipa IS NULL;

-- Gắn từ vào lesson theo từ (không theo id) để vẫn đúng nếu từ đã có sẵn trong kho chung
INSERT INTO lesson_vocab (lesson_id, vocab_id, is_new_word)
SELECT s.lesson_id, v.vocab_id, true
FROM seed_vocab s
JOIN lesson l ON l.lesson_id = s.lesson_id
JOIN vocabulary v ON lower(v.word) = lower(s.word)
                 AND coalesce(v.part_of_speech, '') = coalesce(s.part_of_speech, '')
                 AND v.owner_user_id IS NULL
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------
-- 3. Listening mẫu dạng văn bản (BR-37). Chưa có audio: audio_url = 'pending://'
--    -> job TTS sinh audio khi có ai.model.tts; app phải coi 'pending://' là chưa sẵn sàng.
--    voice_config để '{}' cho tới khi chọn model/giọng TTS.
-- ---------------------------------------------------------------------
INSERT INTO listening_clip (clip_id, topic, title, cefr_level, order_index, audio_url, transcript, status, created_by)
SELECT c.clip_id::uuid, c.topic, c.title, c.cefr_level, c.order_index, c.audio_url, c.transcript::jsonb, c.status,
       'ad000000-0000-4000-8000-000000000001'::uuid
FROM (VALUES
 ('c1100000-0000-4000-8000-000000000001', 'Travel', 'At the check-in desk', 'A2', 1, 'pending://',
  '[{"speaker":"Agent","en":"Good morning. Can I see your passport, please?","vi":"Chào buổi sáng. Cho tôi xem hộ chiếu của anh được không?"},
    {"speaker":"Traveller","en":"Sure, here you are.","vi":"Vâng, đây ạ."},
    {"speaker":"Agent","en":"Do you have any luggage to check in?","vi":"Anh có hành lý ký gửi không?"},
    {"speaker":"Traveller","en":"Just one bag. Is the flight on time?","vi":"Chỉ một túi thôi. Chuyến bay có đúng giờ không?"},
    {"speaker":"Agent","en":"There is a thirty-minute delay. Boarding starts at gate 12.","vi":"Chuyến bay trễ ba mươi phút. Lên máy bay ở cổng 12."}]', 'published'),
 ('c1100000-0000-4000-8000-000000000002', 'Work', 'Moving the team meeting', 'B1', 1, 'pending://',
  '[{"speaker":"Manager","en":"Hi Linh, can we move tomorrow''s meeting to Thursday?","vi":"Chào Linh, mình dời cuộc họp ngày mai sang thứ Năm được không?"},
    {"speaker":"Linh","en":"Thursday works for me, but the report deadline is Wednesday.","vi":"Thứ Năm thì được, nhưng hạn nộp báo cáo là thứ Tư."},
    {"speaker":"Manager","en":"Then please send me a draft on Wednesday afternoon.","vi":"Vậy chiều thứ Tư em gửi anh bản nháp nhé."},
    {"speaker":"Linh","en":"No problem. I will share it with the whole department.","vi":"Không vấn đề gì. Em sẽ gửi cho cả phòng."}]', 'published')
) AS c(clip_id, topic, title, cefr_level, order_index, audio_url, transcript, status)
ON CONFLICT DO NOTHING;

-- Câu hỏi bài nghe, đủ ba loại của Listening.Answer.Types (question_purpose = 'listening'; không cần embedding nên để
-- active). payload đúng dạng backend lưu khi nhập CSV: options là mảng 4 chuỗi, answer là A–D, evidenceLine là chỉ số
-- từ 0 trong transcript. Bản seed cũ dùng loại 'mcq' với payload sai dạng nên được ghi đè; dòng Admin đã sửa thì giữ.
INSERT INTO question_bank (question_id, clip_id, question_text, question_type, question_purpose, payload,
                           topic, cefr_level, status, created_by) VALUES
 ('9b000000-0000-4000-8000-000000000101', 'c1100000-0000-4000-8000-000000000001',
  'What does the agent ask to see first?', 'dialogue_question', 'listening',
  '{"options": ["A ticket", "A passport", "A boarding pass", "A credit card"], "answer": "B", "explanation": "Nhân viên mở đầu bằng câu xin xem hộ chiếu (passport).", "evidenceLine": 0}',
  'Travel', 'A2', 'active', 'ad000000-0000-4000-8000-000000000001'),
 ('9b000000-0000-4000-8000-000000000102', 'c1100000-0000-4000-8000-000000000001',
  'How many bags does the traveller check in?', 'dialogue_question', 'listening',
  '{"options": ["None", "One", "Two", "Three"], "answer": "B", "explanation": "Hành khách nói \"Just one bag\", tức là chỉ một túi.", "evidenceLine": 3}',
  'Travel', 'A2', 'active', 'ad000000-0000-4000-8000-000000000001'),
 ('9b000000-0000-4000-8000-000000000103', 'c1100000-0000-4000-8000-000000000001',
  'How long is the delay?', 'dialogue_question', 'listening',
  '{"options": ["Ten minutes", "Twenty minutes", "Thirty minutes", "One hour"], "answer": "C", "explanation": "Nhân viên báo chuyến bay trễ ba mươi phút (a thirty-minute delay).", "evidenceLine": 4}',
  'Travel', 'A2', 'active', 'ad000000-0000-4000-8000-000000000001'),
 ('9b000000-0000-4000-8000-000000000104', 'c1100000-0000-4000-8000-000000000001',
  'Which word do you hear in the question about check-in?', 'choose_heard', 'listening',
  '{"options": ["language", "luggage", "package", "baggage"], "answer": "B", "explanation": "Nhân viên hỏi \"Do you have any luggage to check in?\"; từ nghe được là luggage (hành lý).", "evidenceLine": 2}',
  'Travel', 'A2', 'active', 'ad000000-0000-4000-8000-000000000001'),
 ('9b000000-0000-4000-8000-000000000105', 'c1100000-0000-4000-8000-000000000001',
  'Boarding starts at ___ 12.', 'fill_blank', 'listening',
  '{"options": ["gate", "date", "late", "game"], "answer": "A", "explanation": "Câu đầy đủ là \"Boarding starts at gate 12\"; gate là cổng lên máy bay.", "evidenceLine": 4}',
  'Travel', 'A2', 'active', 'ad000000-0000-4000-8000-000000000001'),
 ('9b000000-0000-4000-8000-000000000201', 'c1100000-0000-4000-8000-000000000002',
  'When will the meeting take place now?', 'dialogue_question', 'listening',
  '{"options": ["Tomorrow", "Wednesday", "Thursday", "Friday"], "answer": "C", "explanation": "Quản lý đề nghị dời cuộc họp sang thứ Năm (Thursday).", "evidenceLine": 0}',
  'Work', 'B1', 'active', 'ad000000-0000-4000-8000-000000000001'),
 ('9b000000-0000-4000-8000-000000000202', 'c1100000-0000-4000-8000-000000000002',
  'What is due on Wednesday?', 'dialogue_question', 'listening',
  '{"options": ["The report", "The contract", "The salary review", "The schedule"], "answer": "A", "explanation": "Linh nói hạn nộp báo cáo (the report deadline) là thứ Tư.", "evidenceLine": 1}',
  'Work', 'B1', 'active', 'ad000000-0000-4000-8000-000000000001'),
 ('9b000000-0000-4000-8000-000000000203', 'c1100000-0000-4000-8000-000000000002',
  'Who will Linh share the draft with?', 'dialogue_question', 'listening',
  '{"options": ["Only the manager", "A client", "The whole department", "Nobody"], "answer": "C", "explanation": "Linh nói sẽ gửi bản nháp cho cả phòng (the whole department).", "evidenceLine": 3}',
  'Work', 'B1', 'active', 'ad000000-0000-4000-8000-000000000001'),
 ('9b000000-0000-4000-8000-000000000204', 'c1100000-0000-4000-8000-000000000002',
  'Which phrase do you hear?', 'choose_heard', 'listening',
  '{"options": ["on Wednesday evening", "on Wednesday morning", "on Tuesday afternoon", "on Wednesday afternoon"], "answer": "D", "explanation": "Quản lý nói \"please send me a draft on Wednesday afternoon\" (chiều thứ Tư).", "evidenceLine": 2}',
  'Work', 'B1', 'active', 'ad000000-0000-4000-8000-000000000001'),
 ('9b000000-0000-4000-8000-000000000205', 'c1100000-0000-4000-8000-000000000002',
  'Thursday works for me, but the report ___ is Wednesday.', 'fill_blank', 'listening',
  '{"options": ["headline", "deadline", "outline", "timeline"], "answer": "B", "explanation": "Câu đầy đủ là \"the report deadline is Wednesday\"; deadline là hạn nộp.", "evidenceLine": 1}',
  'Work', 'B1', 'active', 'ad000000-0000-4000-8000-000000000001')
ON CONFLICT (question_id) DO UPDATE SET question_text = EXCLUDED.question_text,
    question_type = EXCLUDED.question_type, payload = EXCLUDED.payload
WHERE question_bank.question_type = 'mcq' AND question_bank.question_purpose = 'listening';

-- ---------------------------------------------------------------------
-- 4. Đề Writing: mỗi cặp topic + level 6 đề. embedding_vector NULL nên status = 'retired'
--    (chk_active_prompt_has_embedding). Job P6 tạo embedding rồi chuyển sang 'active'.
-- ---------------------------------------------------------------------
INSERT INTO question_bank (question_id, question_text, question_type, question_purpose, payload,
                           topic, cefr_level, status, created_by) VALUES
 -- Travel A2 (50-100 từ)
 ('9a000000-0000-4000-8000-000000000101', 'Write an email to a friend about your last holiday. Say where you went, how you travelled and what you liked most.', 'email', 'writing_prompt',
  '{"min_words":50,"max_words":100,"rubric_hint":"Past simple; mention place, transport and one favourite thing"}', 'Travel', 'A2', 'retired', 'ad000000-0000-4000-8000-000000000001'),
 ('9a000000-0000-4000-8000-000000000102', 'Describe a place in your country that tourists should visit. Explain why it is special.', 'paragraph', 'writing_prompt',
  '{"min_words":50,"max_words":100,"rubric_hint":"Describe the place and give at least two reasons"}', 'Travel', 'A2', 'retired', 'ad000000-0000-4000-8000-000000000001'),
 ('9a000000-0000-4000-8000-000000000103', 'Write a message to a hotel to book a room. Include the dates, the number of people and one question.', 'email', 'writing_prompt',
  '{"min_words":50,"max_words":100,"rubric_hint":"Polite request; dates, number of guests, one question"}', 'Travel', 'A2', 'retired', 'ad000000-0000-4000-8000-000000000001'),
 ('9a000000-0000-4000-8000-000000000104', 'Tell the story of a problem you had on a trip, for example a delay or lost luggage. What happened and what did you do?', 'paragraph', 'writing_prompt',
  '{"min_words":50,"max_words":100,"rubric_hint":"Sequence words: first, then, finally"}', 'Travel', 'A2', 'retired', 'ad000000-0000-4000-8000-000000000001'),
 ('9a000000-0000-4000-8000-000000000105', 'Do you prefer travelling by train or by plane? Give reasons for your answer.', 'paragraph', 'writing_prompt',
  '{"min_words":50,"max_words":100,"rubric_hint":"State a preference and compare using because and but"}', 'Travel', 'A2', 'retired', 'ad000000-0000-4000-8000-000000000001'),
 ('9a000000-0000-4000-8000-000000000106', 'Write a short plan for a weekend trip: where you will go, what you will pack and what you will do each day.', 'paragraph', 'writing_prompt',
  '{"min_words":50,"max_words":100,"rubric_hint":"Future with will or going to; list items to pack"}', 'Travel', 'A2', 'retired', 'ad000000-0000-4000-8000-000000000001'),
 -- Work B1 (80-150 từ)
 ('9a000000-0000-4000-8000-000000000201', 'Write an email to your manager asking to move a meeting. Explain why and suggest a new time.', 'email', 'writing_prompt',
  '{"min_words":80,"max_words":150,"rubric_hint":"Formal tone; reason and an alternative time"}', 'Work', 'B1', 'retired', 'ad000000-0000-4000-8000-000000000001'),
 ('9a000000-0000-4000-8000-000000000202', 'Describe your ideal job. What would you do every day and why would you enjoy it?', 'essay', 'writing_prompt',
  '{"min_words":80,"max_words":150,"rubric_hint":"Use would; give reasons and examples"}', 'Work', 'B1', 'retired', 'ad000000-0000-4000-8000-000000000001'),
 ('9a000000-0000-4000-8000-000000000203', 'Some people prefer working from home, others prefer the office. Which do you prefer? Give reasons.', 'essay', 'writing_prompt',
  '{"min_words":80,"max_words":150,"rubric_hint":"Opinion with two supporting reasons and a conclusion"}', 'Work', 'B1', 'retired', 'ad000000-0000-4000-8000-000000000001'),
 ('9a000000-0000-4000-8000-000000000204', 'Write a short report about a project you finished. What was the goal, what went well and what was difficult?', 'paragraph', 'writing_prompt',
  '{"min_words":80,"max_words":150,"rubric_hint":"Past tenses; clear structure: goal, success, difficulty"}', 'Work', 'B1', 'retired', 'ad000000-0000-4000-8000-000000000001'),
 ('9a000000-0000-4000-8000-000000000205', 'Write a cover letter for a part-time job. Describe your skills and experience.', 'email', 'writing_prompt',
  '{"min_words":80,"max_words":150,"rubric_hint":"Formal letter; skills linked to the job"}', 'Work', 'B1', 'retired', 'ad000000-0000-4000-8000-000000000001'),
 ('9a000000-0000-4000-8000-000000000206', 'Give advice to a new colleague on their first week at work. What should they do and avoid?', 'paragraph', 'writing_prompt',
  '{"min_words":80,"max_words":150,"rubric_hint":"Modal verbs: should, should not, it is a good idea to"}', 'Work', 'B1', 'retired', 'ad000000-0000-4000-8000-000000000001')
ON CONFLICT DO NOTHING;
