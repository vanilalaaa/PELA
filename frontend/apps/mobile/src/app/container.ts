/**
 * Composition root duy nhất của app mobile: nơi duy nhất khởi tạo adapter trong
 * `core/infrastructure` và `features/<module>/infrastructure` rồi tiêm vào use case ở
 * `features/<module>/application`. Presentation chỉ nhận use case qua `useUseCases()`.
 *
 * Mock hay API cho từng tính năng: `config/dataSources.ts` + EXPO_PUBLIC_DATA_SOURCE.
 */
import type { Database } from '@nozbe/watermelondb';
import { initI18n } from '../core/infrastructure/i18n';
import { createSqliteDatabase } from '../core/infrastructure/database';
import { createApiClient, readApiBaseUrl, type ApiClient } from '../core/infrastructure/http';
import { createSecureTokenStore } from '../core/infrastructure/http/secureTokenStore';
import { createRememberableTokenStore } from '../core/infrastructure/http/rememberableTokenStore';
import { createSecureKeyValueStore } from '../core/infrastructure/storage/secureKeyValueStore';
import type { UseCases } from './UseCasesContext';
import { createAuthUseCases } from '../features/auth/application';
import { createApiAuthRepository } from '../features/auth/infrastructure/ApiAuthRepository';
import { createMockAuthRepository } from '../features/auth/infrastructure/MockAuthRepository';
import { createWritingUseCases } from '../features/writing/application';
import { createApiWritingRepository } from '../features/writing/infrastructure/ApiWritingRepository';
import { createMockWritingRepository } from '../features/writing/infrastructure/MockWritingRepository';
import { createOnboardingUseCases } from '../features/onboarding/application/onboardingUseCases';
import { createMockOnboardingRepository } from '../features/onboarding/infrastructure/MockOnboardingRepository';
import { createWatermelonPlacementProgressStore } from '../features/placement/infrastructure/WatermelonPlacementProgressStore';
import { createWatermelonSurveyDraftStore } from '../features/onboarding/infrastructure/WatermelonSurveyDraftStore';
import { INITIAL_ONBOARDING, writeMockOnboarding } from '../core/infrastructure/mock';
import { parseSessionSnapshot, type SessionSnapshotStore } from './session/sessionSnapshot';
import { createCryptoIdGenerator } from '../core/infrastructure/id/cryptoIdGenerator';
import type { IdGeneratorPort } from '../core/application/idGenerator';
import { createPlacementUseCases } from '../features/placement/application/placementUseCases';
import { createMockPlacementRepository, resetMockPlacement } from '../features/placement/infrastructure/MockPlacementRepository';
import { createRoadmapUseCases, parseRoadmap } from '../features/roadmap/application/roadmapUseCases';
import { createHomeUseCases, parseHomeSummary } from '../features/home/application/homeUseCases';
import { createMockHomeRepository } from '../features/home/infrastructure/MockHomeRepository';
import { createWatermelonSnapshotStore } from '../core/infrastructure/storage/watermelonSnapshotStore';
import { createMockRoadmapRepository } from '../features/roadmap/infrastructure/MockRoadmapRepository';
import { createLessonUseCases } from '../features/lesson/application/lessonUseCases';
import {
  createWatermelonLessonContentCache,
  createWatermelonLessonOutbox,
  createWatermelonLessonProgressStore,
} from '../features/lesson/infrastructure/WatermelonLessonStores';
import { wipeLocalUserData } from '../features/profile/application/localWipe';
import { resetLocalDatabase } from '../core/infrastructure/database/resetDatabase';
import { clearDownloadedAudio, createExpoAudioPlayer, createExpoAudioPrefetch } from '../core/infrastructure/audio/expoAudioPlayer';
import { createMockLessonRepository } from '../features/lesson/infrastructure/MockLessonRepository';
import { createFinalTestUseCases } from '../features/finalTest/application/finalTestUseCases';
import { createMockFinalTestRepository, resetMockFinalTest } from '../features/finalTest/infrastructure/MockFinalTestRepository';
import { createWatermelonFinalTestProgressStore } from '../features/finalTest/infrastructure/WatermelonFinalTestProgressStore';
import { createChallengeUseCases } from '../features/challenge/application/challengeUseCases';
import { createMockChallengeRepository } from '../features/challenge/infrastructure/MockChallengeRepository';
import { createListeningUseCases } from '../features/listening/application/listeningUseCases';
import { createMockListeningRepository } from '../features/listening/infrastructure/MockListeningRepository';
import { createProfileUseCases, parseProfile } from '../features/profile/application/profileUseCases';
import { createMockProfileRepository, readMockGoogleAccount, setMockGoogleAccount, resetMockProfile } from '../features/profile/infrastructure/MockProfileRepository';
import { createAccountUseCases } from '../features/profile/application/accountUseCases';
import { createMockAccountRepository, resetMockAccount } from '../features/profile/infrastructure/MockAccountRepository';
import { resetSnapshotResources } from './hooks/useSnapshotResource';
import { createExpoImagePicker, createExpoImageProcessor } from '../core/infrastructure/image/expoImage';
import { createSocialUseCases, parseFriendsSnapshot } from '../features/social/application/socialUseCases';
import { createMockSocialRepository, resetMockSocial } from '../features/social/infrastructure/MockSocialRepository';
import { createGamificationUseCases } from '../features/gamification/application/gamificationUseCases';
import { createMockGamificationRepository, resetMockBadges } from '../features/gamification/infrastructure/MockGamificationRepository';
import { createSettingsUseCases } from '../features/settings/application/settingsUseCases';
import { createMockSettingsRepository } from '../features/settings/infrastructure/MockSettingsRepository';
import { createLevelUseCases } from '../features/level/application/levelUseCases';
import { createMockLevelRepository, resetMockLevel } from '../features/level/infrastructure/MockLevelRepository';
import { createWatermelonLevelProgressStore } from '../features/level/infrastructure/WatermelonLevelProgressStore';
import { useSession } from './session/sessionStore';
import { createSyncUseCases } from '../features/sync/application/syncUseCases';
import { createMockSyncRepository } from '../features/sync/infrastructure/MockSyncRepository';
import { FEATURES, resolveDataSource, type DataSource, type FeatureName } from './config/dataSources';

let databasePromise: Promise<Database> | null = null;

/** Gọi 1 lần ở App.tsx, trước khi render NavigationContainer. */
export function bootstrap() {
  initI18n();
}

/**
 * Lazy-init WatermelonDB (SQLite, dùng được trên dev build/device thật — KHÔNG hoạt động
 * trong Expo Go vì cần native module). WatermelonDB giữ dữ liệu offline và outbox.
 */
export function getDatabase(): Promise<Database> {
  if (!databasePromise) {
    databasePromise = createSqliteDatabase();
  }
  return databasePromise;
}

// ---------------------------------------------------------------------------------------------
// Phiên đăng nhập: tầng điều hướng (bước d) đăng ký listener để về AuthStack khi refresh thất bại.
// ---------------------------------------------------------------------------------------------
const sessionExpiredListeners = new Set<() => void>();

export function onSessionExpired(listener: () => void): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

const apiBaseUrl = readApiBaseUrl();
/** Token phiên: secure-store khi "Ghi nhớ đăng nhập", ngược lại chỉ trong bộ nhớ (Auth.Login.Remember). */
const tokenStore = createRememberableTokenStore(createSecureTokenStore());
/** Nơi mock lưu trạng thái cần còn sau khi mở lại app (vd. onboarding) — cùng secure-store với phiên. */
const mockStore = createSecureKeyValueStore();

/** null khi chưa cấu hình EXPO_PUBLIC_API_BASE_URL (mọi tính năng chạy mock). */
const apiClient: ApiClient | null = apiBaseUrl
  ? createApiClient({
      baseUrl: apiBaseUrl,
      tokenStore,
      onSessionExpired: () => sessionExpiredListeners.forEach((listener) => listener()),
    })
  : null;

const dataSourceEnv = { forced: process.env.EXPO_PUBLIC_DATA_SOURCE, apiBaseUrl };

/** Nguồn dữ liệu thực tế của một tính năng (đã tính EXPO_PUBLIC_DATA_SOURCE và base URL). */
export function dataSourceOf(feature: FeatureName): DataSource {
  return resolveDataSource(feature, dataSourceEnv);
}

/** Bảng nguồn thực tế của mọi tính năng (hiển thị ở DevUiKit). */
export function resolvedDataSources(): Record<FeatureName, DataSource> {
  return Object.fromEntries(FEATURES.map((f) => [f, dataSourceOf(f)])) as Record<FeatureName, DataSource>;
}

/** Hạ tầng dùng chung để tạo Api<Feature>Repository (bước c). */
export const infrastructure = { apiClient, tokenStore } as const;

/**
 * Chọn repository theo nguồn dữ liệu. Tính năng chưa có Api repository (chưa có endpoint, xem
 * docs/api-requests.md) luôn dùng mock dù bảng ghi 'api'.
 */
function pick<R>(feature: FeatureName, mock: () => R, api?: (client: ApiClient['client']) => R): R {
  if (dataSourceOf(feature) === 'api' && api && apiClient) return api(apiClient.client);
  if (__DEV__ && dataSourceOf(feature) === 'api' && !api) {
    console.warn(`[container] ${feature}: chưa có Api repository, dùng mock`);
  }
  return mock();
}

/** Bộ sinh id phía client (outbox, answer_id, report_id) — expo-crypto randomUUID. */
export const idGenerator: IdGeneratorPort = createCryptoIdGenerator();

/** Ảnh chụp phiên (tài khoản + bước onboarding) trên WatermelonDB localStorage, dùng khi mở app lúc lỗi mạng. */
const SESSION_SNAPSHOT_KEY = 'session.snapshot';
export const sessionSnapshots: SessionSnapshotStore = {
  async load() {
    const db = await getDatabase();
    return parseSessionSnapshot(await db.localStorage.get<unknown>(SESSION_SNAPSHOT_KEY));
  },
  async save(snapshot) {
    const db = await getDatabase();
    await db.localStorage.set(SESSION_SNAPSHOT_KEY, snapshot);
  },
  async clear() {
    const db = await getDatabase();
    await db.localStorage.remove(SESSION_SNAPSHOT_KEY);
  },
};

/** Bản nháp khảo sát (ROB-1) trên WatermelonDB localStorage. */
const surveyDrafts = createWatermelonSurveyDraftStore(getDatabase);

/**
 * Chỉ dùng ở DevUiKit (__DEV__): đưa onboarding mock về surveyPending và xoá nháp khảo sát, giữ phiên.
 * Caller tự chuyển session sang nhánh Onboarding.
 */
export async function resetMockOnboardingForDev(): Promise<void> {
  if (!__DEV__) return;
  await writeMockOnboarding(mockStore, INITIAL_ONBOARDING);
  await resetMockPlacement(mockStore);
  await surveyDrafts.clear();
  await createWatermelonPlacementProgressStore(getDatabase).clear();
}

/** Chỉ dùng ở DevUiKit (__DEV__): đưa Final Test mock về chưa thi lượt nào. */
export async function resetMockFinalTestForDev(): Promise<void> {
  if (!__DEV__) return;
  await resetMockFinalTest(mockStore);
}

/** Chỉ dùng ở DevUiKit (__DEV__): đưa mock đổi cấp về ban đầu (cấp theo onboarding, không thời gian chờ). */
export async function resetMockLevelForDev(): Promise<void> {
  if (!__DEV__) return;
  await resetMockLevel(mockStore);
  await createWatermelonLevelProgressStore(getDatabase).clear();
}

/** Chỉ dùng ở DevUiKit (__DEV__): đưa hồ sơ mock (tên, username, ảnh, hạn đổi) và huy hiệu ghim về ban đầu. */
export async function resetMockProfileForDev(): Promise<void> {
  if (!__DEV__) return;
  await Promise.all([resetMockProfile(mockStore), resetMockBadges(mockStore), useCases.profile.snapshots.clear()]);
}

/** Chỉ dùng ở DevUiKit (__DEV__): đưa bạn bè, lời mời, danh sách chặn và báo cáo mock về ban đầu. */
export async function resetMockSocialForDev(): Promise<void> {
  if (!__DEV__) return;
  await Promise.all([resetMockSocial(mockStore), useCases.social.snapshots.clear(), useCases.profile.snapshots.clear()]);
}

/** Chỉ dùng ở DevUiKit (__DEV__): xóa email chờ xác minh, bộ đếm mật khẩu sai và đánh dấu tài khoản đã xóa (mock). */
export async function resetMockAccountForDev(): Promise<void> {
  if (!__DEV__) return;
  await resetMockAccount(mockStore);
  await setMockGoogleAccount(mockStore, false);
  await useCases.profile.snapshots.clear();
}

/** Chỉ dùng ở DevUiKit (__DEV__): bật/tắt tài khoản Google chưa có mật khẩu (CO-6) để thử 44 ẩn và 46b gõ XÓA. */
export async function toggleMockGoogleAccountForDev(): Promise<boolean> {
  if (!__DEV__) return false;
  const next = !(await readMockGoogleAccount(mockStore));
  await setMockGoogleAccount(mockStore, next);
  await useCases.profile.snapshots.clear();
  resetSnapshotResources();
  return next;
}

/** Chỉ dùng ở DevUiKit (__DEV__): xoá ảnh chụp Home/Roadmap để thử trạng thái chưa có dữ liệu. */
export async function clearLearningSnapshotsForDev(): Promise<void> {
  if (!__DEV__) return;
  await Promise.all([useCases.home.snapshots.clear(), useCases.roadmap.snapshots.clear()]);
}

/** Use case của mọi tính năng, đã tiêm repository (mock hoặc API). */
export const useCases: UseCases = {
  auth: createAuthUseCases(pick('auth', () => createMockAuthRepository(mockStore), createApiAuthRepository), tokenStore),
  onboarding: createOnboardingUseCases(pick('onboarding', () => createMockOnboardingRepository(mockStore)), surveyDrafts),
  placement: createPlacementUseCases(
    pick('placement', () => createMockPlacementRepository(mockStore)),
    createWatermelonPlacementProgressStore(getDatabase),
    () => Date.now(),
  ),
  home: createHomeUseCases(
    pick('home', () => createMockHomeRepository(mockStore)),
    createWatermelonSnapshotStore(getDatabase, 'home.snapshot', parseHomeSummary),
  ),
  roadmap: createRoadmapUseCases(
    pick('roadmap', () => createMockRoadmapRepository(mockStore)),
    createWatermelonSnapshotStore(getDatabase, 'roadmap.snapshot', parseRoadmap),
  ),
  lesson: createLessonUseCases(
    pick('lesson', () => createMockLessonRepository(mockStore)),
    {
      content: createWatermelonLessonContentCache(getDatabase),
      progress: createWatermelonLessonProgressStore(getDatabase),
      outbox: createWatermelonLessonOutbox(getDatabase),
    },
    idGenerator,
    () => new Date(),
    createExpoAudioPrefetch(),
  ),
  audio: createExpoAudioPlayer(),
  finalTest: createFinalTestUseCases(
    pick('finalTest', () => createMockFinalTestRepository(mockStore)),
    createWatermelonFinalTestProgressStore(getDatabase),
  ),
  challenge: createChallengeUseCases(pick('challenge', createMockChallengeRepository)),
  writing: createWritingUseCases(pick('writing', createMockWritingRepository, createApiWritingRepository)),
  listening: createListeningUseCases(pick('listening', createMockListeningRepository)),
  profile: createProfileUseCases(
    pick('profile', () => createMockProfileRepository(mockStore, () => useSession.getState().me?.fullName ?? null)),
    createWatermelonSnapshotStore(getDatabase, 'profile.snapshot', parseProfile),
    createExpoImageProcessor(),
  ),
  imagePicker: createExpoImagePicker(),
  account: createAccountUseCases(
    createMockAccountRepository(mockStore, () => useSession.getState().me?.email ?? null),
    {
      // Đổi mật khẩu: server thu hồi token cũ, lưu token mới để thiết bị này không bị đăng xuất.
      onTokens: (tokens) => tokenStore.set(tokens),
      // Xóa tài khoản xong: xóa token, toàn bộ WatermelonDB (bảng, outbox, localStorage), audio đã tải, bộ nhớ đệm (BR-33).
      onDeleted: async () => {
        await wipeLocalUserData([
          { name: 'token', run: () => tokenStore.clear() },
          { name: 'database', run: async () => resetLocalDatabase(await getDatabase()) },
          { name: 'audio', run: clearDownloadedAudio },
          { name: 'snapshots', run: () => sessionSnapshots.clear() },
          { name: 'memory', run: async () => resetSnapshotResources() },
        ]);
      },
    },
  ),
  social: createSocialUseCases(
    pick('social', () => createMockSocialRepository(mockStore)),
    createWatermelonSnapshotStore(getDatabase, 'friends.snapshot', parseFriendsSnapshot),
    idGenerator,
  ),
  gamification: createGamificationUseCases(pick('gamification', () => createMockGamificationRepository(mockStore))),
  settings: createSettingsUseCases(pick('settings', createMockSettingsRepository)),
  sync: createSyncUseCases(pick('sync', createMockSyncRepository)),
  level: createLevelUseCases(
    pick('level', () => createMockLevelRepository(mockStore, () => useSession.getState().me?.email ?? null)),
    createWatermelonLevelProgressStore(getDatabase),
    () => Date.now(),
    async () => {
      await Promise.all([useCases.home.snapshots.clear(), useCases.roadmap.snapshots.clear(), useCases.profile.snapshots.clear()]);
    },
  ),
};
