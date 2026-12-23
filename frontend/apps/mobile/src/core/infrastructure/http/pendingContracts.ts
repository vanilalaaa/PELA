import type { paths } from '@pela/api-contract';

/**
 * DTO TẠM của mobile cho endpoint có trong docs/architecture/Thiet_Ke_Clean_Architect-SRS4.3.md (Bảng 6.3–6.12)
 * nhưng chưa có trong `docs/api/openapi.yaml`. Viết theo quy ước của openapi (camelCase, lỗi chung `Error`,
 * danh sách `{items, …}`); mỗi mục ghi `// PENDING API-xx` (docs/api-requests.md).
 * Khi openapi có endpoint: xóa mục ở đây, chạy `pnpm gen:api` và đổi chỗ gọi sang `client` thường.
 */

/**
 * Các endpoint chờ đặc tả; thêm theo từng feature. Hiện không có DTO tạm nào: mọi đường dẫn và trường mobile dùng đều đã có
 * trong openapi (bí danh ở `contractTypes.ts`).
 */
export type PendingPaths = Record<never, never>;

/** Mọi đường dẫn mobile được gọi: openapi và DTO tạm. */
export type ContractPaths = paths & PendingPaths;
