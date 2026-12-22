-- V31: cấu hình cho màn Admin Listening và Báo cáo (MNT-3).
--   API-30: danh sách giọng TTS dựng sẵn của Gemini (https://ai.google.dev/gemini-api/docs/speech-generation).
--   API-33: số báo cáo tối đa mỗi lần bỏ qua hàng loạt.
INSERT INTO system_setting (setting_key, value, description) VALUES
 ('ai.tts.voices',
  '["Achernar","Achird","Algenib","Algieba","Alnilam","Aoede","Autonoe","Callirrhoe","Charon","Despina","Enceladus","Erinome","Fenrir","Gacrux","Iapetus","Kore","Laomedeia","Leda","Orus","Puck","Pulcherrima","Rasalgethi","Sadachbia","Sadaltager","Schedar","Sulafat","Umbriel","Vindemiatrix","Zephyr","Zubenelgenubi"]',
  'BR-37: giọng TTS Admin chọn được cho từng người nói; đổi model TTS thì kiểm lại danh sách này'),
 ('admin.bulk_max_reports', '100', 'UC-29: số báo cáo tối đa mỗi lần bỏ qua hàng loạt')
ON CONFLICT (setting_key) DO NOTHING;
