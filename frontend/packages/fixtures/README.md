# @pela/fixtures

Test vector JSON dùng chung cho `packages/domain` (Vitest) và backend Java (JUnit).
Khoá JSON dùng `snake_case`. Khi đổi luật nghiệp vụ, sửa fixture trước rồi cho cả hai phía pass.

- `sm2-cases.json` — SM-2 (BR-26)
- `stars-cases.json` — tính sao theo độ chính xác / điểm Writing và phần tăng khi làm lại (BR-16, BR-17, BR-18, BR-36)
- `item-generator-cases.json` — PRNG Mulberry32, FNV-1a, sinh câu hỏi luyện từ theo luật và chấm đáp án tất định (Challenge.Generate.Rules, BR-23)
- `challenge-compose-cases.json` — chọn từ cho Daily/Weekly Challenge trước khi sinh câu (UC-21, UC-22, Challenge.Generate.DueList/Size): `composeChallenge` (TS) và `ChallengeComposer` (Java)
- `word-count-cases.json` — đếm từ Writing (UC-10): `countWords` (TS) và `TextAnalysis.countWords` (Java)
- `password-cases.json` — luật mật khẩu (Auth.Register.Validate) và mức độ mạnh: `evaluatePassword` (TS)
- `writing-import-cases.json` — kiểm một thẻ đề Writing khi nhập (UC-19, 20 ≤ minWords ≤ maxWords ≤ 300): `validateWritingItem` (TS); JUnit nhờ Văn nối (API-38)

## `mock/` — dữ liệu giả cho Mock repository (ngoại lệ camelCase)

- `mock/<feature>.json`: dữ liệu mẫu mà `Mock<Feature>Repository` của mobile trả về khi chưa có API.
- **Ngoại lệ:** khoá dùng **camelCase** cho khớp OpenAPI và kiểu domain của client. Các file này không phải test vector và không dùng cho JUnit; quy ước `snake_case` ở trên không áp dụng.
- Không chứa dữ liệu thật hay PII; id là UUID mẫu.
