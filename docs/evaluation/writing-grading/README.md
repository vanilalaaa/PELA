# Đánh giá chấm Writing bằng AI (PER-2)

PER-2 (SRS): chấm Writing bằng AI phải phát hiện lỗi ngữ pháp với Precision/Recall ≥ 85% trên bộ kiểm thử 100–150 câu có
đáp án do người chú thích, và ≥ 98% phản hồi là JSON hợp lệ, đúng định dạng. Precision/Recall báo cáo theo từng loại lỗi:
grammar, spelling, word_choice, repetition, punctuation.

## Kết quả gần nhất (25/12/2026)

| Prompt | Grammar precision | Grammar recall | JSON hợp lệ | PER-2 | Trạng thái |
| --- | --- | --- | --- | --- | --- |
| [v3](../results/2026-12-25-gemini/README.md) | 57,1% | 100% | 100% | Không đạt | Giữ để so sánh |
| [v4](../results/2026-12-25-gemini-v4/README.md), suy nghĩ mặc định | 97,6% | 100% | 100% | Đạt ngưỡng (*) | Đã thay: 27% lượt (39/147) quá 8 giây ngay cả với bài một câu |
| [v4, suy nghĩ LOW](../results/2026-12-25-gemini-v4/README.md) | 93,0% | 100% | 100% | Đạt ngưỡng (*) | **Đang dùng** (V38, V39) |

(*) Chưa phải kết quả PER-2 chính thức: PER-2 yêu cầu tập held-out, mà v4 được viết sau khi xem lỗi của v3 trên chính bộ này. Cần đo trên
100–150 câu mới do người rà.

## Bộ dev — `dev-set.csv`

35 câu do AI soạn, chỉ để chỉnh prompt, không dùng để kết luận PER-2 nên không cần người rà. Không được trùng bộ test; ví dụ trong
prompt cũng không được trùng hai bộ này (`WritingEvaluationDatasetTest` kiểm).

## Bộ dữ liệu — `dataset.csv`

Hiện có **148 câu** (10 câu mẫu đầu file và 138 câu bổ sung, nằm trong khoảng 100–150 của PER-2):

| Loại | Số câu / số lỗi |
| --- | --- |
| Lỗi grammar | 40 lỗi |
| Lỗi spelling | 30 lỗi |
| Lỗi word_choice | 30 lỗi |
| Lỗi repetition | 19 lỗi |
| Lỗi punctuation | 20 lỗi |
| Câu đúng hoàn toàn (không có lỗi) | 21 câu |

Một số câu có hai đến ba lỗi (khoảng 8 câu cuối nhóm bổ sung). **138 câu bổ sung là bản nháp do trợ lý AI soạn với lỗi cài có chủ
đích** theo kiểu người học Việt Nam hay mắc (chia động từ, mạo từ, giới từ đi với từ, chính tả hay sai, nối câu bằng dấu phẩy,
thiếu dấu hỏi). Mỗi câu chỉ có đúng các lỗi đã ghi. **SRS yêu cầu đáp án do người chú thích**, nên người phụ trách phải đọc từng
dòng. File rà nộp ngày 25/12/2026: 147 câu `reviewed = 1`, câu 079 bị bỏ (`x`).

Quy ước gán loại lỗi (để các câu ranh giới nhất quán):

- Giới từ hoặc từ đi kèm sai (`interested on`, `since three years`, `looked the window`, `on 8 o'clock`) và dùng sai từ
  (`strictly`, `hardly`, `machine`) là `word_choice`.
- Nối hai mệnh đề độc lập chỉ bằng dấu phẩy (`It was raining, we stayed at home.`) và thiếu dấu câu cuối câu là
  `punctuation`.
- Chia sai động từ, thiếu hoặc sai mạo từ (`is teacher`, `a elephant`), sai số ít/nhiều là `grammar`.
- Các câu `repetition` gồm cả khuôn "X is …, X is …" và lặp từ cách xa nhau trong đoạn dài.

| Cột | Ý nghĩa |
| --- | --- |
| `id` | Số thứ tự câu, không trùng. |
| `sentence` | Câu/đoạn ngắn learner viết (đặt trong `"..."` nếu có dấu phẩy). |
| `expected_issues` | Các lỗi THẬT, cách nhau bởi `\|`, mỗi lỗi dạng `category:đoạn_sai`. Để trống nếu câu không có lỗi. |
| `reviewer` | Người được giao rà câu này (Văn 74 câu, Uyên 74 câu). |
| `reviewed` | Trống = chưa rà; `1` = người rà đã đọc và đồng ý với đáp án; `x` = bỏ câu này. |
| `note` | Ghi chú của người rà (tuỳ chọn). |

**Chỉ câu có `reviewed = 1` được đưa vào phép đo.** Người rà điền cột này, không để AI hay script điền thay. Rà xong **trước** khi
xem kết quả đo; không sửa đáp án để số đẹp hơn.

- `category` ∈ `grammar`, `spelling`, `word_choice`, `repetition`, `punctuation`.
- `style` là gợi ý, không phải lỗi, nên không chú thích và không tính vào điểm.
- `đoạn_sai` là đoạn trích nguyên văn trong câu (không phân biệt hoa thường), không chứa `|`. Ô có dấu phẩy thì đặt cả ô
  trong `"..."`, vd `"grammar:buy|punctuation:, it"`.
- Ví dụ: `"My freind and I usually goes to the library.",spelling:freind|grammar:goes`
- `WritingEvaluationDatasetTest` (chạy trong `./gradlew build`) kiểm tra định dạng file và việc mỗi `đoạn_sai` có trong câu.

## Cách chấm điểm

- Mỗi câu được gửi tới prompt `writing_grading`, đọc thẳng từ migration của phiên bản đang đo (v3: V8, v4: V38)
  (system, body, response schema, temperature 0.2). Biến prompt được dựng giống `WritingGradingService`; đề là
  "free writing", trình độ lấy từ `WRITING_EVAL_LEVEL` (mặc định B1).
- Issue AI trả về được định vị bằng chính `WritingGrading.locate` của server. Issue không định vị được thì bị bỏ, giống
  khi chạy thật. Issue `style` bị loại.
- Một issue dự đoán là **đúng** (TP) nếu cùng loại và có vị trí chồng lên một lần xuất hiện của `đoạn_sai` kỳ vọng.
  - Precision = issue dự đoán đúng / tổng issue dự đoán.
  - Recall = issue kỳ vọng được tìm thấy / tổng issue kỳ vọng.
- JSON hợp lệ = số câu nhận được output qua kiểm tra schema / tổng số câu. Output không hợp lệ là lỗi `INVALID_JSON`.
  Lỗi mạng hoặc quá tải (`TIMEOUT`, `UPSTREAM_ERROR`, `RATE_LIMITED`) được thống kê riêng và không tính vào mẫu số.
- Output không hợp lệ không được gọi lại, để đo đúng tỉ lệ JSON hợp lệ của một lần gọi. Chỉ lỗi mạng, quá tải và hạn mức phút được
  thử lại, tối đa 3 lần, giãn cách 5/15/45 giây hoặc theo gợi ý của Gemini. Hết hạn mức ngày thì dừng.

## Chạy

Cần `GEMINI_API_KEY`, lấy từ biến môi trường hoặc `backend/.env`; key không bao giờ được in ra. Test này **không**
chạy trong `./gradlew build`.

```bash
cd backend
./gradlew externalTest --tests "com.pela.writing.WritingGradingEvaluationTest"
```

Windows: `.\gradlew.bat externalTest --tests "com.pela.writing.WritingGradingEvaluationTest"`

Biến tuỳ chọn:

- `WRITING_EVAL_SET`: `test` (mặc định, chỉ câu đã rà), `dev`, `dev-essay` (ghép 7 câu dev thành một bài) hoặc `latency`
  (`latency-essays.csv`: 6 bài khoảng 150 và 300 từ, không có đáp án, chỉ đọc độ trễ).
- `WRITING_EVAL_THINKING`: mức suy nghĩ của model, vd `LOW`. Mặc định theo prompt: v4 là `LOW` (V39), v3 là
  `default` (không gửi, để model tự chọn).
- `WRITING_EVAL_PROMPT_VERSION`: `3` hoặc `4` (mặc định).
- `WRITING_EVAL_PARALLEL`: số lượt gọi cùng lúc (mặc định 1).
- `WRITING_EVAL_LEVEL`: trình độ learner.
- `WRITING_EVAL_BATCH`: số câu gọi AI mới trong một lần chạy (mặc định không giới hạn). Câu đã gọi được giữ trong
  `writing-grading-cache.jsonl` trong thư mục kết quả; chạy lại là làm tiếp. Xoá tệp này nếu muốn đo lại từ đầu.
- `WRITING_EVAL_PAUSE_MS`: nghỉ giữa các lượt gọi, vd `4000` khi hạn mức 15 lượt/phút.
- `GEMINI_TEXT_MODEL`: model. Mặc định `gemini-3.8-flash`, giống seed `ai.model.text`.

Kết quả nằm trong `backend/build/evaluation/writing-grading-v{phiên bản}` (bộ dev thêm đuôi `-dev`):

- `writing-grading-results.csv`: Precision/Recall theo loại, cộng các dòng `overall`, `valid_json_rate` và `latency_ms`.
- `writing-grading-details.csv`: từng câu, gồm trạng thái, lỗi kỳ vọng, lỗi dự đoán kèm vị trí, và độ trễ.

Ma trận nhầm lẫn và chỉ số phát hiện lỗi không xét loại: `python tools/evaluation/grading_confusion.py DATASET.csv DETAILS.csv [OUT_DIR]`.

Khi đã gọi hết và có từ 100 câu đã rà trở lên, test sẽ **fail** nếu grammar Precision/Recall < 0.85 hoặc tỉ lệ JSON hợp lệ < 0.98.
Với ít hơn 100 câu hoặc còn câu chưa gọi, test chỉ ghi báo cáo.
