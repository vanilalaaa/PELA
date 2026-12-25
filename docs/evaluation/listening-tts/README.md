# Audio Listening: model và giọng đang dùng (BR-37)

Ghi theo cấu hình mặc định trong migration ngày 25/12/2026. DB thật có thể đã đổi: kiểm bằng câu SQL cuối trang.

| Mục | Giá trị | Nguồn |
|---|---|---|
| Model | `gemini-3.8-flash-tts` | `system_setting` `ai.model.tts` (V5) |
| Model dự phòng | `gemini-3.8-flash-lite-tts` | mô tả của setting (V6) |
| Dạng request | `SPEECH_CONFIG` | `GEMINI_TTS_VARIANT`, mặc định trong `application.yml` |
| Giọng được chọn | 30 giọng dựng sẵn | `ai.tts.voices` (V31); Admin chọn cho từng người nói |

```sql
SELECT setting_key, value FROM system_setting WHERE setting_key IN ('ai.model.tts', 'ai.tts.voices');
SELECT tts_model, count(*) FROM listening_clip GROUP BY tts_model;
```

Chưa có đánh giá nghe thử của người: khi nghe, ghi lại bài, giọng, và lỗi phát âm hoặc ngắt câu vào thư mục này.
