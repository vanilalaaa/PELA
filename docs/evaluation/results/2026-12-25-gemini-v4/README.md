# PER-2: prompt chấm Writing v4 so với v3, 25/12/2026

Model `gemini-3.8-flash`, trình độ B1, temperature 0.2. Prompt v4 ở `db/migrations/V38__writing_grading_prompt_v4.sql`. Số của v3 ở
[2026-12-25-gemini](../2026-12-25-gemini/README.md), giữ nguyên.

**Kết luận: v4 đạt PER-2 và được bật (V38).** Điều kiện đặt ra trước khi đo là v4 tốt hơn v3 ở tổng thể và không loại nào tụt quá 5 điểm.
Tổng thể tốt hơn rõ, nhưng precision của `repetition` tụt 9,5 điểm (100% xuống 90,5%), tức **không đủ điều kiện thứ hai**. Người phụ trách
đã xem số liệu và quyết định vẫn bật ngày 25/12/2026.

## Cách đo

1. Viết v4 theo định nghĩa ngôn ngữ học của từng loại lỗi. Ví dụ trong prompt không lấy từ bộ test hay bộ dev.
2. Chỉnh trên bộ dev riêng 35 câu (`docs/evaluation/writing-grading/dev-set.csv`): vòng 1 đúng 29/29 lỗi và không báo nhầm, nên không
   cần vòng 2.
3. Commit để chốt prompt, rồi chạy bộ test 147 câu **đúng một lần** (147 lượt gọi). Không sửa prompt hay đáp án sau đó.

## Bộ test 147 câu

| Loại | Precision v3 | Precision v4 | Recall v3 | Recall v4 |
|---|---|---|---|---|
| **grammar (PER-2 ≥ 85%)** | 57,1% | **97,6%** | 100% | **100%** |
| spelling | 100% | 100% | 100% | 100% |
| word_choice | 87,5% | 100% | 48,3% | 96,6% |
| repetition | 100% | **90,5%** | 100% | 100% |
| punctuation | 87,5% | 95,2% | 35,0% | 100% |
| Tất cả | 78,4% | 97,2% | 79,7% | 99,3% |

| Chỉ số khác | v3 | v4 |
|---|---|---|
| JSON hợp lệ (≥ 98%) | 100% (147/147) | 100% (147/147) |
| Phát hiện lỗi không xét loại, recall | 99,3% (137/138) | 100% (138/138) |
| Phát hiện lỗi không xét loại, precision | 96,7% (148/153) | 97,9% (138/141) |
| Câu đúng bị báo lỗi | 1/21 | 0/21 |
| Độ trễ p50 / P95 / lâu nhất | 7,1 / 11,9 / 18,3 s | 6,4 / 13,8 / 41,3 s |
| Lượt lâu hơn 8 s | 46/144 (32%) | 39/147 (27%) |
| Token trung bình mỗi lượt (vào / ra / tổng) | 526 / 312 / 1348 | 1105 / 299 / 2010 |

v3 gọi lần lượt, v4 gọi 5 luồng song song, nên đừng so độ trễ quá sát.

## Loại yếu nhất: repetition

Hai lỗi thừa là `bought` (câu 089) và `wore` (câu 094). Cả hai từ đều lặp đúng 3 lần trong câu nên khớp luật "lặp ≥ 3 lần" của v4 và của
bộ đếm trong server; đáp án chỉ ghi `bag` và `coat`. Đáp án không được sửa sau khi xem kết quả. Các lỗi còn lại: câu 067
(`go to home`) AI ghi `grammar` vì sửa bằng cách bỏ "to"; câu 092 AI báo thêm nối câu bằng dấu phẩy, đáp án không ghi.

## Giới hạn của phép đo

- Quy ước phân loại của v4 được viết **sau khi** đã xem lỗi của v3 trên chính bộ test này. Câu và ví dụ không bị dùng lại, nhưng số v4 vẫn có
  thể đẹp hơn thực tế. Muốn chắc thì đo thêm trên câu mới do người rà.
- Yêu cầu ban đầu nêu một số ví dụ trùng bộ test (`interested in`, `married to`, `make/do`, `rob/steal`, `turn on the light`…). Prompt chỉ giữ
  định nghĩa tổng quát và dùng ví dụ khác, để không lộ đáp án.
- Bộ dev do AI soạn, chưa có người rà, chỉ dùng để chỉnh prompt.

## Vấn đề phát hiện thêm: giới hạn 8 giây

`ai.grading_timeout_ms` là 8000 (SI-1.2), thử lại một lần rồi đưa vào hàng đợi. Bài đo chờ tới 60 giây nên không thấy lỗi, nhưng khi chạy
thật khoảng 27–32% lượt gọi cho **một câu** đã quá 8 giây; bài viết dài có thể còn chậm hơn. Cả v3 và v4 đều bị. Đã xử lý bằng
`prompt_template.thinking_level = LOW` như prompt sinh đề, kết quả ở dưới.

### `thinking_level = LOW` trên bộ test: đạt, đã bật (V39)

Chạy bộ test 147 câu đúng một lần với LOW, cùng prompt v4, theo quyết định của người phụ trách ngày 25/12/2026.

| Loại | Precision v3 | v4 mặc định | v4 LOW | Recall v3 | v4 mặc định | v4 LOW |
|---|---|---|---|---|---|---|
| **grammar (≥ 85%)** | 57,1% | 97,6% | **93,0%** | 100% | 100% | **100%** |
| spelling | 100% | 100% | 100% | 100% | 100% | 100% |
| word_choice | 87,5% | 100% | 96,6% | 48,3% | 96,6% | 96,6% |
| repetition | 100% | 90,5% | 100% | 100% | 100% | 100% |
| punctuation | 87,5% | 95,2% | 95,2% | 35,0% | 100% | 100% |
| Tất cả | 78,4% | 97,2% | 96,5% | 79,7% | 99,3% | 99,3% |

| | v4 mặc định | v4 LOW |
|---|---|---|
| Độ trễ p50 / P95 / lâu nhất | 6,4 / 13,8 / 41,3 s | 3,3 / 5,3 / 8,0 s |
| Lượt quá 8 s | 39/147 (27%) | 0/147 |
| JSON hợp lệ | 147/147 | 147/147 |
| Token trung bình mỗi lượt | 2010 | 1410 |
| Câu đúng bị báo lỗi | 0/21 | 0/21 |

LOW đủ cả hai điều kiện đặt ra ban đầu so với v3: tốt hơn ở tổng thể và không loại nào tụt. Ba lỗi grammar sai: câu 007 (`is`) và 028
(`this`) là lỗi không có thật; câu 071 (`near of`) sai loại. Đây là lần thứ hai bộ test được dùng cho v4, nên các lần đo sau cần câu mới.

### Thử trên bộ dev trước khi chạy bộ test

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

- Với mức mặc định, cả 5 bài ghép đều quá 8 giây: khi chạy thật, phần lớn bài viết sẽ hết giờ ở cả hai lần gọi rồi vào hàng đợi, và lượt chấm
  lại dùng cùng giới hạn 8 giây.
- LOW đưa mọi lượt xuống dưới 8 giây nhưng bài khoảng 60 từ chỉ còn dư 0,7 giây; bài dài hơn vẫn có thể hết giờ.
- LOW báo thừa vài lỗi grammar (từ lặp hai lần, dấu phẩy nối câu một lần). Bộ dev quá nhỏ để kết luận về mức 85%.

Tệp thô: `writing-grading-*.csv`; vòng dev ở `dev/`, thử LOW ở `dev-low/`, bộ test với LOW ở `low/`, bài ghép ở `dev-essay/` và `dev-essay-low/`.
