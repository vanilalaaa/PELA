import type { CreateMockWiring } from './mockWiringTypes';

/**
 * Bản production của `mockWiring.ts` (metro.config.js trỏ sang khi NODE_ENV=production): không có server giả hay công cụ
 * dev. Tính năng đã chuyển sang `Api<Feature>Repository` luôn gọi backend thật.
 */
export const createMockWiring: CreateMockWiring = () => null;
