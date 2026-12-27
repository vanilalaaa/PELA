-- V40: SI-1.2, UC-23 E1 (SRS 4.3.1): chờ mỗi lượt chấm Writing tối đa 20 giây thay vì 8. Bài khoảng 300 từ mất tới 10,8 giây
-- (docs/evaluation/results/2026-12-25-gemini-v4).
UPDATE system_setting SET value = '20000' WHERE setting_key = 'ai.grading_timeout_ms';
