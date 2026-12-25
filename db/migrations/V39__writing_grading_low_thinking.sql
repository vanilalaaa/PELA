-- V39: prompt chấm Writing v4 dùng mức suy nghĩ LOW. Mức mặc định của model làm phần lớn bài viết quá giới hạn 8 giây (SI-1.2);
-- LOW giữ được PER-2 (docs/evaluation/results/2026-12-25-gemini-v4).
UPDATE prompt_template SET thinking_level = 'LOW' WHERE name = 'writing_grading' AND version = 4;
