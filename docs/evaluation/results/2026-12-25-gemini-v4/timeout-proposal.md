# Đề xuất: giới hạn chờ chấm Writing 8 giây thành 20 giây

**Trạng thái: đã duyệt và áp dụng ngày 25/12/2026** (V40, SRS 4.3.1 bản Markdown, sơ đồ, tài liệu kiến trúc). Bản SRS `.docx` chưa sửa.

## Lý do

Prompt v4 LOW, 6 bài dài: 2/3 bài khoảng 300 từ quá 8 s (8,2 s và 10,8 s). Ngân hàng đề có đề tới 300 từ. Khi quá giờ, backend gọi lại một lần với cùng giới hạn,
nên bài dài dễ hết giờ cả hai lần rồi vào hàng đợi; lượt chấm lại cũng dùng 8 s nên có thể tiếp tục hết giờ, dù AI vẫn trả được kết quả.

20 s gần gấp đôi lượt lâu nhất đo được (10,8 s). Mẫu chỉ có 6 bài, nên sau khi áp dụng cần theo dõi `latencyMs` trong log `AI call: feature=grading`.

## Ảnh hưởng

- Trường hợp xấu nhất người học chờ 2 × 20 = 40 s (hiện là 16 s) trước khi thấy thông báo "đang chờ chấm lại". Chấm chạy ở nền nên người học rời màn được; app
  hỏi kết quả tối đa 60 s, vẫn đủ.
- Thời gian giữ bài tự tính theo setting (2 × timeout + 60 s) nên không phải sửa code.
- PER-2 không đổi.

## Migration (V40)

```sql
-- SI-1.2, UC-23 E1: bài khoảng 300 từ chấm mất tới 10,8 s (docs/evaluation/results/2026-12-25-gemini-v4)
UPDATE system_setting SET value = '20000' WHERE setting_key = 'ai.grading_timeout_ms';
```

## Sửa SRS (cả bản .docx và `docs/srs/SRS_1.md`)

**SI-1.2**

> Hiện tại: The backend shall enforce an 8-second response timeout on grading calls and a 4-second P95 budget on Writing prompt generation calls, applying the
> fallback of BR-7 on failure.
>
> Đề xuất: The backend shall enforce a **20-second** response timeout **on each grading call** and a 4-second P95 budget on Writing prompt generation calls,
> applying the fallback of BR-7 on failure. **The grading timeout is configurable (MNT-3).**

Câu sau của SI-1.2 (content import, audio generation) giữ nguyên.

**UC-23 E1**

> Hiện tại: E1 Timeout or Invalid JSON. The API does not respond within 8 seconds, or returns invalid JSON.
>
> Đề xuất: E1 Timeout or Invalid JSON. The API does not respond within **20 seconds**, or returns invalid JSON.

Phần còn lại của E1 giữ nguyên.

## Ba chỗ khác cũng ghi 8 giây, cần sửa cùng để không mâu thuẫn

| Chỗ | Hiện tại | Đề xuất |
|---|---|---|
| SRS, Writing.Grade`.Timeout` | does not respond within 8 seconds | does not respond within **20 seconds** |
| SRS, sơ đồ tuần tự chấm Writing, và `docs/diagrams/05_seq_writing-grading.mmd` | (8 s timeout) | (**20 s** timeout) |
| Tài liệu kiến trúc, bảng hành vi khi lỗi, dòng "Chấm bài Writing" | Timeout 8 giây | Timeout **20 giây** |

Ngoài ra thêm một dòng vào Revision History của SRS.
