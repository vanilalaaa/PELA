# Nhập lộ trình A1–C2 lên Supabase dev (24/12/2026)

UC-18: 10 Topic, 240 từ từ [`roadmap-A1-C2.csv`](../../../tools/content/roadmap-A1-C2.csv).
Nguồn và giấy phép: [`SOURCES.md`](../../content/SOURCES.md).

## Kết luận

- Đã lưu và phát hành đủ 10 Topic; không trùng thứ tự; mỗi Topic mới có 3 Lesson, 24 từ.
- Smoke test qua API: 5/6 mục đạt. Mục **audio không đạt**: từ mới chưa có `audio_url` và app chưa có `expo-speech`.
- Chưa thử trên app mobile.

## Cách chạy

- Nhập qua API Admin bằng `tools/content/import_roadmap.py`, vì admin-web không có màn UC-18 (GAP-124).
- Backend chạy ở máy, nối Supabase dev; tắt migration, seed, job nền, Gemini, email và push.
- Người dùng tự đăng nhập tài khoản Admin và tài khoản học viên test.

## Nhập và phát hành

| Lần xem trước | Lỗi | Cảnh báo | Kết quả |
|---|---|---|---|
| 1: `topic_order` bắt đầu từ 1 | 7 `TOPIC_ORDER_TAKEN` (A1 ×3, A2 ×3, B1 ×1) | 0 | Không lưu |
| 2: A1, A2 dùng 4–6; B1 dùng 2 | 0 | 0 | Đã lưu nháp |

Không có từ nào trùng (cùng từ và từ loại) với từ đã có trong hệ thống.

Danh sách Topic sau khi phát hành (tất cả `published`):

| Cấp | Thứ tự | Topic | Lesson | Từ | Mới | Learner được báo |
|---|---|---|---|---|---|---|
| A1 | 1 | Daily Life | 3 | 24 | | |
| A1 | 2 | Work | 3 | 24 | | |
| A1 | 3 | Technology | 3 | 24 | | |
| A1 | 4 | Food and Drink | 3 | 24 | x | 4 |
| A1 | 5 | Animals and Nature | 3 | 24 | x | 4 |
| A1 | 6 | Clothes and Shopping | 3 | 24 | x | 4 |
| A2 | 1 | Travel | 3 | 28 | | |
| A2 | 2 | Daily Life | 3 | 24 | | |
| A2 | 3 | Technology | 3 | 24 | | |
| A2 | 4 | Health and Body | 3 | 24 | x | 5 |
| A2 | 5 | Nature and Weather | 3 | 24 | x | 5 |
| A2 | 6 | Sports and Leisure | 3 | 24 | x | 5 |
| B1 | 1 | Work | 3 | 28 | | |
| B1 | 2 | Environment | 3 | 24 | x | 0 |
| B2 | 1 | Business and Finance | 3 | 24 | x | 0 |
| C1 | 1 | Mind and Emotions | 3 | 24 | x | 0 |
| C2 | 1 | Language and Rhetoric | 3 | 24 | x | 0 |

Thông báo nằm trong app; push tắt trong lần chạy này.

## Smoke test

Chạy `tools/content/smoke_roadmap.py` bằng một tài khoản học viên mới. Câu hỏi được đối chiếu với từ trong CSV.

| Mục | Kết quả | Chi tiết |
|---|---|---|
| Mở Lesson 1 của Topic mới (Business and Finance, B2) | Đạt | 8 thẻ từ, 8 câu hỏi |
| Lesson có audio hoặc đọc bằng `expo-speech` | **Không đạt** | 0/8 từ có `audio_url`; `expo-speech` chưa cài ở mobile |
| Final Test rút đủ 20 câu (Business and Finance) | Đạt | 20 câu, 20 từ khác nhau, đều khớp CSV |
| Placement định hướng C2 rút câu từ C1 | Đạt | 15/15 câu là từ C1 mới |
| Level-Up lên B2 rút được câu | Đạt | 20/20 câu là từ B2 mới |
| Level-Up chấm đúng | Đạt | Trả lời đúng 20/20, lên B2 |

## Vấn đề ghi nhận

- **Audio:** chưa có `audio_url` thì không nghe được phát âm và bộ sinh câu hỏi không tạo câu nghe–chọn cho 240 từ mới.
  `expo-speech` chỉ giải quyết phần phát âm; cần cài thư viện và tạo dev build mới.
- **Lưu chậm:** request lưu 240 từ mất khoảng 3 phút (hơn 700 câu SQL chạy lần lượt tới Supabase). Lần đầu script chỉ chờ
  60 giây nên báo lỗi, nhưng backend vẫn lưu xong. Script nay chờ tối đa 10 phút; backend chưa sửa.
- **Tài liệu:** nhóm đã chốt cách nạp bằng script CSV qua API admin ở review #57; GAP-124 đã sửa theo.
- **Cập nhật sau review #57 (25/12/2026):** đã sửa 102 từ trên Supabase dev bằng `import_roadmap.py --update` (A1 55, A2 13,
  B1 10, B2 8, C1 11, C2 5). Đối chiếu lại sau khi sửa: không còn từ nào khác CSV.
  Smoke test chạy lại bằng tài khoản mới: 5/6 mục đạt như lần đầu, chỉ audio không đạt. Sau đó sửa thêm hai từ theo lượt
  review thứ hai (câu ví dụ của corn, câu dịch của jacket), đối chiếu khớp CSV.

## Chưa kiểm chứng

- Mở Lesson và làm Final Test trên thiết bị thật, kể cả khi offline.
- Lesson và Final Test của 9 Topic mới còn lại (smoke test chỉ học Topic B2).
