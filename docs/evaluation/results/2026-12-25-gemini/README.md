# Đo với Gemini thật, 25/12/2026

Model `gemini-3.8-flash` và `gemini-embedding-001`, chạy từ máy dev, gói trả phí. Postgres chạy ở máy (Testcontainers), không chạm Supabase.

| Chỉ tiêu | SRS | Kết quả | Kết luận |
|---|---|---|---|
| P95 sinh đề ≤ 4 s | PER-3 | 3,73 s (n = 20, p50 2,95 s; 20/20 đề do AI sinh) | Đạt |
| P95 cache hit ≤ 300 ms, không tính embed | PER-9 | 24 ms (n = 20, 0 lần trượt cache) | Đạt |
| Chấm Writing: JSON hợp lệ ≥ 98% | PER-2 | 100% (147/147) | Đạt |
| Chấm Writing: grammar recall ≥ 85% | PER-2 | 100% (40/40) | Đạt |
| Chấm Writing: grammar precision ≥ 85% | PER-2 | **57,1% (40/70)** | **Không đạt** |
| ≥ 90% đề đúng chủ đề và trình độ | PER-3 | đã sinh 50 đề (51 lượt gọi) | Chờ hai người chấm |

Độ trễ đo với DB ở cùng máy. Khi deploy phải đặt backend cùng vùng Supabase; P95 sinh đề chỉ còn dư khoảng 0,27 s.

## PER-2 theo loại lỗi (147 câu, prompt `writing_grading` v3)

| Loại | Precision | Recall |
|---|---|---|
| grammar | 57,1% | 100% |
| spelling | 100% | 100% |
| word_choice | 87,5% | 48,3% |
| repetition | 100% | 100% |
| punctuation | 87,5% | 35,0% |
| Tất cả | 78,4% | 79,7% |

**Nguyên nhân: AI tìm đúng chỗ sai nhưng xếp khác loại so với đáp án.** Nếu bỏ qua tên loại lỗi, AI tìm được 137/138 lỗi (99,3%) và
148/153 lỗi AI báo là có thật (96,7%). Đây là số phân tích thêm, không thay cho chỉ tiêu của SRS.

- 14 lỗi giới từ đi với từ (`interested on`, `married with`) đáp án ghi `word_choice`, AI ghi `grammar`.
- 13 lỗi nối hai mệnh đề bằng dấu phẩy (`It was raining, we stayed…`) đáp án ghi `punctuation`, AI ghi `grammar`.
- Prompt v3 không nói rõ ranh giới giữa các loại này, còn quy ước nằm ở README của bộ dữ liệu.
- 21 câu đúng hoàn toàn: AI báo nhầm 1 câu (134).
- Lỗi duy nhất không khớp vị trí (câu 072, `on 8 o'clock`) do server gạch vào chữ "on" trong "lesson". `WritingGrading.locate` đã sửa
  sau lần đo để ưu tiên nguyên từ; các số trên là số **trước** khi sửa và không đổi vì AI xếp lỗi này vào `grammar`.

Câu 085 được người rà ghi trước khi đo là "chấp nhận nếu AI gắn grammar"; bảng trên vẫn chấm chặt theo đáp án.

Đáp án và ngưỡng được giữ nguyên sau khi xem kết quả. Nếu sửa prompt để ghi rõ quy ước phân loại thì phải đo lại trên câu **mới**, vì
bộ này đã dùng để tìm ra nguyên nhân.

## Phân tích v3 (từ dữ liệu đã lưu, không gọi thêm Gemini)

Ma trận nhầm lẫn: hàng là đáp án, cột là loại AI gán tại đúng vị trí đó. Hàng "không có" là lỗi AI báo ở chỗ đáp án không có lỗi.

| Đáp án \ AI | grammar | spelling | word_choice | punctuation | repetition | style | không có |
|---|---|---|---|---|---|---|---|
| grammar | **40** | 0 | 0 | 0 | 0 | – | 0 |
| spelling | 0 | **30** | 0 | 0 | 0 | – | 0 |
| word_choice | 14 | 0 | **14** | 0 | 0 | – | 1 |
| punctuation | 13 | 0 | 0 | **7** | 0 | – | 0 |
| repetition | 0 | 0 | 0 | 0 | **19** | – | 0 |
| không có | 2 | 0 | 2 | 1 | 0 | – | |

Cột `style` không đo được ở v3: bài đo khi đó bỏ gợi ý `style` trước khi lưu. Từ v4 trở đi có lưu.

30 lỗi grammar AI báo sai:

| Nhóm | Số lỗi |
|---|---|
| (a) Đúng vị trí nhưng sai loại | 28 |
| (b) Báo lỗi không có thật, trong câu có lỗi khác | 2 (câu 028 `this`; câu 072 là do server gạch nhầm chữ "on" trong "lesson") |
| (c) Báo trên câu không có lỗi | 0 |

Phát hiện lỗi không xét loại (chỉ khớp vị trí, bỏ `style`): recall **99,3%** (137/138), precision **96,7%** (148/153), câu đúng bị báo
nhầm 1/21. Vậy v3 phát hiện tốt, chỉ yếu ở phân loại.

Độ trễ một lượt chấm (144 lượt có log, gọi lần lượt): p50 7,1 s, P95 11,9 s, lâu nhất 18,3 s.

Tạo lại bảng: `python tools/evaluation/grading_confusion.py docs/evaluation/writing-grading/dataset.csv
docs/evaluation/results/2026-12-25-gemini/writing-grading-details.csv`. Tệp: `writing-grading-confusion.csv`,
`writing-grading-detection.csv`, `writing-grading-grammar-wrong.csv`.

Tệp thô: `writing-grading-results.csv`, `writing-grading-details.csv`, `latency-generate.csv`, `latency-cache-hit.csv`.
