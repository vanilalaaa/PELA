# PER-2: chấm Writing bằng prompt v4 + thinking LOW, 25/12/2026

**Kết luận: cấu hình đang chạy đạt các ngưỡng của PER-2 trên bộ 147 câu này, nhưng chưa phải kết quả PER-2 chính thức.** PER-2 yêu cầu
tập held-out, mà quy ước của v4 được viết sau khi xem lỗi của v3 trên chính bộ này; cần đo lại trên câu mới. Cấu hình: prompt `writing_grading` v4 (V38) với `thinking_level = LOW` (V39), model
`gemini-3.8-flash`, trình độ B1, temperature 0.2. Đo trên 147 câu:

- grammar: precision **93,0%**, recall **100%** (cần ≥ 85%);
- JSON hợp lệ **147/147** (cần ≥ 98%);
- độ trễ P95 **5,3 s**, không lượt nào quá 8 s với bài một câu;
- không loại lỗi nào tụt so với v3, cả precision lẫn recall.

v4 với mức suy nghĩ mặc định (chỉ V38) là bước trung gian, đã được thay bằng LOW vì quá chậm.

**Giới hạn cần đọc cùng kết luận:**

- Bộ test đã được dùng **3 lần** (v3, v4 mặc định, v4 LOW), và quy ước phân loại của v4 được viết **sau khi xem lỗi của v3** trên chính bộ
  này. Câu và ví dụ của bộ test không nằm trong prompt, nhưng số của v4 vẫn có thể đẹp hơn thực tế. Kết quả PER-2 chính thức
  phải đo trên 100–150 câu mới do người rà.
- Bài dài khoảng 300 từ có lượt quá 8 s (2/3 bài), nên giới hạn chờ đã tăng lên 20 s (V40), xem [Độ trễ với bài dài](#độ-trễ-với-bài-dài).

## Kết quả của cấu hình đang chạy

n là số lỗi trong đáp án. TP: lỗi trong đáp án mà AI tìm được, đúng loại. FP: lỗi AI báo không khớp đáp án. FN: lỗi AI bỏ sót hoặc xếp sai loại.

| Loại | n | TP | FP | FN | Precision | Recall |
|---|---|---|---|---|---|---|
| **grammar** | 40 | 40 | 3 | 0 | **93,0%** | **100%** |
| spelling | 30 | 30 | 0 | 0 | 100% | 100% |
| word_choice | 29 | 28 | 1 | 1 | 96,6% | 96,6% |
| repetition | 19 | 19 | 0 | 0 | 100% | 100% |
| punctuation | 20 | 20 | 1 | 0 | 95,2% | 100% |
| Tất cả | 138 | 137 | 5 | 1 | 96,5% | 99,3% |

Ba lỗi FP của grammar: câu 007 (`is`) và 028 (`this`) là lỗi không có thật; câu 071 (`near of`) đúng chỗ nhưng đáp án xếp `word_choice`, nên
cũng là lỗi FN duy nhất của `word_choice`.

## So với v3 và bước trung gian

| Loại | n | v3: TP / FP / FN | v3: P / R | v4 mặc định: TP / FP / FN | v4 mặc định: P / R | v4 LOW: TP / FP / FN | v4 LOW: P / R |
|---|---|---|---|---|---|---|---|
| **grammar** | 40 | 40 / 30 / 0 | 57,1% / 100% | 40 / 1 / 0 | 97,6% / 100% | 40 / 3 / 0 | **93,0% / 100%** |
| spelling | 30 | 30 / 0 / 0 | 100% / 100% | 30 / 0 / 0 | 100% / 100% | 30 / 0 / 0 | 100% / 100% |
| word_choice | 29 | 14 / 2 / 15 | 87,5% / 48,3% | 28 / 0 / 1 | 100% / 96,6% | 28 / 1 / 1 | 96,6% / 96,6% |
| repetition | 19 | 19 / 0 / 0 | 100% / 100% | 19 / 2 / 0 | 90,5% / 100% | 19 / 0 / 0 | 100% / 100% |
| punctuation | 20 | 7 / 1 / 13 | 87,5% / 35,0% | 20 / 1 / 0 | 95,2% / 100% | 20 / 1 / 0 | 95,2% / 100% |
| Tất cả | 138 | 110 / 33 / 28 | 78,4% / 79,7% | 137 / 4 / 1 | 97,2% / 99,3% | 137 / 5 / 1 | 96,5% / 99,3% |

Precision = số lỗi AI báo đúng / tổng số lỗi AI báo. Ở `repetition`, v3 báo 29 lần, đều đúng, cho 19 lỗi vì có câu được báo nhiều chỗ; do đó
precision "Tất cả" của v3 là 120/153, không phải TP / (TP + FP).

| Chỉ số khác | v3 | v4 mặc định | v4 LOW |
|---|---|---|---|
| JSON hợp lệ | 147/147 | 147/147 | **147/147** |
| Phát hiện lỗi không xét loại, recall | 137/138 | 138/138 | 138/138 |
| Phát hiện lỗi không xét loại, precision | 148/153 | 138/141 | 139/142 |
| Câu đúng bị báo lỗi | 1/21 | 0/21 | 0/21 |
| Độ trễ p50 / P95 / lâu nhất | 7,1 / 11,9 / 18,3 s | 6,4 / 13,8 / 41,3 s | **3,3 / 5,3 / 8,0 s** |
| Lượt quá 8 s | 46/144 (32%) | 39/147 (27%) | **0/147** |
| Token trung bình mỗi lượt | 1348 | 2010 | 1410 |

**Vì sao độ trễ của v3 chỉ có 144 lượt:** 3 câu đầu được gọi trước trong một lượt chạy thử để kiểm tra kết nối. Lượt đo chính dùng lại câu trả lời
đã lưu của 3 câu đó nên không gọi lại, và độ trễ khi ấy chỉ nằm trong log của từng lượt chạy. Precision, recall và JSON vẫn tính đủ 147 câu. Ba lượt
thử mất 5,7 đến 7,4 s; cộng vào thì p50 và P95 không đổi, số lượt quá 8 s là 46/147 (31%).

v3 gọi lần lượt, v4 gọi 5 luồng song song, nên đừng so độ trễ quá sát.

## Repetition: AI bắt đúng, đáp án ghi thiếu

Hai FP của v4 mặc định là `bought` (câu 089) và `wore` (câu 094). **AI bắt đúng:** cả hai từ đều lặp 3 lần trong câu, khớp luật "lặp ≥ 3 lần" của
prompt và của bộ đếm trong server. Đáp án ghi thiếu vì chỉ có `bag` và `coat`. **Đáp án vẫn không sửa**, vì sửa sau khi xem kết quả sẽ làm phép đo mất
khách quan; hai lỗi này vẫn bị tính là FP trong bảng. v4 LOW không báo hai từ này.

## Độ trễ với bài dài

Khi đo, `ai.grading_timeout_ms` là 8000 (SI-1.2): quá giờ thì thử lại một lần rồi đưa bài vào hàng đợi. Bài đo chờ tới 60 giây để thấy thời gian thật. Prompt v4 LOW,
6 lượt gọi, 2 luồng song song:

| Bài | Số từ | Độ trễ |
|---|---|---|
| L150-1 | 163 | 6,7 s |
| L150-2 | 160 | 7,7 s |
| L150-3 | 156 | 5,8 s |
| L300-1 | 324 | **10,8 s** |
| L300-2 | 317 | **8,2 s** |
| L300-3 | 318 | 6,4 s |

| Nhóm | p50 | Lâu nhất | Lượt quá 8 s |
|---|---|---|---|
| Khoảng 150 từ (3) | 6,7 s | 7,7 s | 0/3 |
| Khoảng 300 từ (3) | 8,2 s | 10,8 s | **2/3** |
| Tất cả (6) | 6,7 s | 10,8 s | **2/6** |

Cả 6 lượt đều trả JSON hợp lệ. Mẫu nhỏ nên chỉ đủ để thấy giới hạn 8 s là quá sát, chưa đủ để ước lượng P95. Giới hạn đã được
duyệt tăng lên 20 s (V40): [timeout-proposal.md](timeout-proposal.md). Bài đo là `docs/evaluation/writing-grading/latency-essays.csv`, do AI soạn, không có đáp án nên không
dùng để tính precision và recall.

## Cách đo

1. Viết v4 theo định nghĩa ngôn ngữ học của từng loại lỗi. Yêu cầu ban đầu nêu một số ví dụ trùng bộ test (`interested in`, `married to`, `make/do`,
   `rob/steal`, `turn on the light`…); prompt chỉ giữ định nghĩa tổng quát và dùng ví dụ khác, để không lộ đáp án.
2. Chỉnh trên bộ dev riêng 35 câu (`docs/evaluation/writing-grading/dev-set.csv`, do AI soạn, chưa có người rà): vòng 1 đúng 29/29 lỗi và không báo
   nhầm, nên không cần vòng 2.
3. Commit để chốt prompt, rồi chạy bộ test một lần với mức suy nghĩ mặc định. Precision `repetition` tụt 9,5 điểm so với v3, quá mức 5 điểm đặt ra
   trước; người phụ trách đã xem số liệu và quyết định vẫn bật (V38).
4. Khoảng 27% lượt quá 8 s, nên thử LOW trên bộ dev, rồi chạy bộ test thêm một lần với LOW. LOW đủ cả hai điều kiện ban đầu so với v3 và được bật (V39).

Không sửa prompt hay đáp án sau bước 2.

### Thử LOW trên bộ dev

Cùng prompt v4, gọi 5 luồng song song. "Bài ghép" là 5 bài, mỗi bài nối 7 câu dev (khoảng 60 từ).

| | Mặc định | LOW |
|---|---|---|
| 35 câu đơn: p50 / P95 | 6,7 / 10,0 s | **3,3 / 4,1 s** |
| 35 câu đơn: lượt quá 8 s | 6/35 | **0/35** |
| 5 bài ghép: p50 / lâu nhất | 12,6 / 18,5 s | **7,0 / 7,3 s** |
| 5 bài ghép: lượt quá 8 s | **5/5** | **0/5** |
| Câu đơn: precision / recall grammar | 7/7, 7/7 | 7/8, 7/7 |
| Bài ghép: precision / recall grammar | 7/7, 7/7 | 7/9, 7/7 |
| JSON hợp lệ | 40/40 | 40/40 |

LOW báo thừa vài lỗi grammar trên bộ dev (từ lặp hai lần, dấu phẩy nối câu một lần).

## Tệp thô

| Thư mục | Nội dung |
|---|---|
| `low/` | **Cấu hình đang chạy**, bộ test 147 câu |
| (thư mục này) | v4 mặc định, bộ test 147 câu |
| `latency-low/` | v4 LOW, 6 bài dài |
| `dev/`, `dev-low/` | Bộ dev, mức mặc định và LOW |
| `dev-essay/`, `dev-essay-low/` | Bài ghép từ bộ dev, mức mặc định và LOW |

Số của v3: [2026-12-25-gemini](../2026-12-25-gemini/README.md), giữ nguyên.
