import type { Schemas, paths } from '@pela/api-contract';

/**
 * DTO TẠM của mobile cho endpoint có trong docs/architecture/Thiet_Ke_Clean_Architect-SRS4.3.md (Bảng 6.3–6.12)
 * nhưng chưa có trong `docs/api/openapi.yaml`. Viết theo quy ước của openapi (camelCase, lỗi chung `Error`,
 * danh sách `{items, …}`); mỗi mục ghi `// PENDING API-xx` (docs/api-requests.md).
 * Khi openapi có endpoint: xóa mục ở đây, chạy `pnpm gen:api` và đổi chỗ gọi sang `client` thường.
 */

// PENDING API-54 (lượt chấm còn lại trong ngày): Bảng 6.8 ghi `GET /practice/writing/prompts` trả "kèm số lượt chấm còn
// lại trong ngày", openapi chỉ trả mảng `WritingBankPrompt`. Phản hồi là mảng nên trường tạm đặt trên từng đề (cùng giá
// trị), không bắt buộc: thiếu thì app chỉ biết hết lượt khi nhận 429.
export type WritingBankPromptDto = Schemas['WritingBankPrompt'] & {
  gradingsLeftToday?: number | null;
  dailyGradingLimit?: number | null;
};

/** Các endpoint chờ đặc tả; thêm theo từng feature (hiện không có: mọi đường dẫn mobile gọi đều đã có trong openapi). */
export type PendingPaths = Record<never, never>;

/** Mọi đường dẫn mobile được gọi: openapi và DTO tạm. */
export type ContractPaths = paths & PendingPaths;
