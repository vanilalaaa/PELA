import type { Database } from '@nozbe/watermelondb';
import type { PelaClient } from '@pela/api-contract';
import type { TokenStore } from '../core/infrastructure/http/tokenStore';
import type { LearnerStatsPort } from '../core/application/learnerStatsPort';
import type { HomeSummary } from '../features/home/application/types';
import type { KeyValueStore } from '../core/infrastructure/storage/keyValueStore';
import type { UseCases } from './UseCasesContext';

/**
 * Hợp đồng giữa container và phần mock chỉ có ở bản dev. `mockWiring.ts` (dev) và `mockWiring.stub.ts` (production,
 * metro.config.js trỏ sang khi build production) cùng xuất `createMockWiring` theo kiểu này; file này không import mock.
 */

export type DevMockMode = 'normal' | 'error' | 'empty';

/** Một lựa chọn dev đọc/ghi bằng hook (zustand). */
export interface DevChoice<T extends string> {
  options: readonly T[];
  useValue(): [T, (next: T) => void];
}

export interface DevFakeScenario {
  id: string;
  description: string;
  active: boolean;
}

/** Công cụ cho màn DevUiKit. */
export interface DevMockTools {
  mockMode: DevChoice<DevMockMode>;
  learningVariant: DevChoice<string>;
  finalTestOutcome: DevChoice<string>;
  resetOnboarding(): Promise<void>;
  resetFinalTest(): Promise<void>;
  resetLevel(): Promise<void>;
  resetProfile(): Promise<void>;
  resetSocial(): Promise<void>;
  resetAccount(): Promise<void>;
  /** Bật/tắt tài khoản Google chưa có mật khẩu (CO-6); trả trạng thái mới. */
  toggleGoogleAccount(): Promise<boolean>;
  /** Kịch bản của server giả. */
  scenarios(): DevFakeScenario[];
  setScenario(id: string, active: boolean): void;
  /** Đưa server giả (dữ liệu, phiên) về dữ liệu mẫu. */
  resetFakeServer(): Promise<void>;
}

export interface MockWiringDeps {
  mockStore: KeyValueStore;
  tokenStore: TokenStore;
  onSessionExpired: () => void;
  getDatabase: () => Promise<Database>;
  /**
   * Lấy use case lúc gọi (container tạo use case sau mock wiring). Không đặt tên `useCases`: tiền tố `use`
   * khiến luật rules-of-hooks coi đây là Hook.
   */
  getUseCases: () => UseCases;
}

export interface MockWiring {
  /** Client openapi-fetch chạy trên server giả: `Api<Feature>Repository` dùng nó ở chế độ mock. */
  client: PelaClient;
  /** Cấp phiên mới của server giả cho người học mặc định (mock tài khoản kiểu cũ dùng sau khi đổi mật khẩu). */
  issueSession(): { accessToken: string; refreshToken: string };
  dev: DevMockTools;
  /** Sao và streak dùng chung của server giả cho mock kiểu cũ (Trang chủ, Hồ sơ, Bài học). */
  learnerStats(userId: () => string): LearnerStatsPort;
  /** Thử thách hôm nay của server giả cho thẻ Trang chủ; lỗi → null. */
  todayChallenge(): Promise<Pick<HomeSummary, 'challenge' | 'dueReviewCount'> | null>;
  /** Kịch bản `lesson.incomplete` đang bật: mock Bài học trả 422 LESSON_INCOMPLETE khi nộp. */
  lessonIncomplete(): boolean;
}

export type CreateMockWiring = (deps: MockWiringDeps) => MockWiring | null;
