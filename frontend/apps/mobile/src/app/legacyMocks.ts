/**
 * Mock repository KIỂU CŨ (trả domain trực tiếp, không qua HTTP), còn trong bundle production TẠM THỜI cho tới khi từng
 * feature chuyển sang `Api<Feature>Repository` + server giả (`mockWiring.ts`). Chuyển xong feature nào thì xóa dòng đó.
 * Container chỉ lấy mock kiểu cũ qua file này (luật dependency-cruiser). Hiện chỉ còn Sync (không có endpoint trong openapi).
 */
import { createMockSyncRepository } from '../features/sync/infrastructure/MockSyncRepository';

export function createLegacyMocks() {
  return { sync: createMockSyncRepository };
}
