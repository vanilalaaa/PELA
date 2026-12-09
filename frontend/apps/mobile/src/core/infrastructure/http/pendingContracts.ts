import type { Client, PelaClient, paths } from '@pela/api-contract';

/**
 * DTO TẠM của mobile cho endpoint có trong docs/architecture/Thiet_Ke_Clean_Architect-SRS4.3.md (Bảng 6.3–6.12)
 * nhưng chưa có trong `docs/api/openapi.yaml`. Viết theo quy ước của openapi (camelCase, lỗi chung `Error`,
 * danh sách `{items, …}`); mỗi mục ghi `// PENDING API-xx` (docs/api-requests.md).
 * Khi openapi có endpoint: xóa mục ở đây, chạy `pnpm gen:api` và đổi chỗ gọi sang `client` thường.
 */

/** Khuôn một phản hồi JSON của openapi-typescript. */
export type JsonResponse<T> = { headers: { [name: string]: unknown }; content: { 'application/json': T } };

/** Các endpoint chờ đặc tả; thêm theo từng feature. */
export interface PendingPaths {}

/** Mọi đường dẫn mobile được gọi: openapi và DTO tạm. */
export type ContractPaths = paths & PendingPaths;

/** Client có kiểu cho endpoint tạm (cùng `fetch`, middleware và base URL với client chính). */
export const pending = (client: PelaClient) => client as unknown as Client<PendingPaths>;
