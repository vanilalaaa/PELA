/**
 * Composition root duy nhất của app mobile: nơi duy nhất khởi tạo adapter trong
 * `core/infrastructure` và `features/<module>/infrastructure` rồi tiêm vào use case ở
 * `features/<module>/application`. Presentation chỉ nhận use case qua `useUseCases()`.
 *
 * Mock hay API cho từng tính năng: `config/dataSources.ts` + EXPO_PUBLIC_DATA_SOURCE.
 */
import { Platform } from 'react-native';
import type { Database } from '@nozbe/watermelondb';
import { initI18n } from '../core/infrastructure/i18n';
import { createSqliteDatabase } from '../core/infrastructure/database';
import type { PelaClient } from '@pela/api-contract';
import { createApiClient, readApiBaseUrl, type ApiClient } from '../core/infrastructure/http';
import { createSecureTokenStore } from '../core/infrastructure/http/secureTokenStore';
import { createRememberableTokenStore } from '../core/infrastructure/http/rememberableTokenStore';
import { createSecureKeyValueStore } from '../core/infrastructure/storage/secureKeyValueStore';
import type { UseCases } from './UseCasesContext';
import { createAuthUseCases, createPasswordResetCodes, nativeGoogleEnabled, type GoogleIdentityPort } from '../features/auth/application';
import { createMemoryResendCooldownStore } from '../features/auth/infrastructure/memoryResendCooldownStore';
import { createApiAuthRepository } from '../features/auth/infrastructure/ApiAuthRepository';
import { createNativeGoogleIdentity } from '../features/auth/infrastructure/NativeGoogleIdentity';
import { applyDraftSyncFate, createWritingDraftUseCases, createWritingUseCases } from '../features/writing/application';
import { createWatermelonDraftSyncState } from '../features/writing/infrastructure/draftOutbox';
import { createApiWritingRepository } from '../features/writing/infrastructure/ApiWritingRepository';
import { createWatermelonWritingDraftStore } from '../features/writing/infrastructure/WatermelonWritingDraftStore';
import { createOnboardingUseCases } from '../features/onboarding/application/onboardingUseCases';
import { createWatermelonSurveyDraftStore } from '../features/onboarding/infrastructure/WatermelonSurveyDraftStore';
import { parseSessionSnapshot, type SessionSnapshotStore } from './session/sessionSnapshot';
import { createCryptoIdGenerator } from '../core/infrastructure/id/cryptoIdGenerator';
import type { IdGeneratorPort } from '../core/application/idGenerator';
import { createPlacementUseCases } from '../features/placement/application/placementUseCases';
import { createWatermelonPlacementProgressStore } from '../features/placement/infrastructure/WatermelonPlacementProgressStore';
import { createRoadmapUseCases, parseRoadmap } from '../features/roadmap/application/roadmapUseCases';
import { createHomeUseCases, parseHomeSummary } from '../features/home/application/homeUseCases';
import { createWatermelonSnapshotStore } from '../core/infrastructure/storage/watermelonSnapshotStore';
import { createLessonUseCases } from '../features/lesson/application/lessonUseCases';
import {
  createWatermelonLessonContentCache,
  createWatermelonLessonOutbox,
  createWatermelonLessonProgressStore,
} from '../features/lesson/infrastructure/WatermelonLessonStores';
import { wipeLocalUserData } from '../features/profile/application/localWipe';
import { resetLocalDatabase } from '../core/infrastructure/database/resetDatabase';
import { clearDownloadedAudio, createExpoAudioPlayer, createExpoAudioPrefetch } from '../core/infrastructure/audio/expoAudioPlayer';
import { createFinalTestUseCases } from '../features/finalTest/application/finalTestUseCases';
import { createWatermelonFinalTestProgressStore } from '../features/finalTest/infrastructure/WatermelonFinalTestProgressStore';
import { createChallengeUseCases } from '../features/challenge/application/challengeUseCases';
import { parseChallengeProgress, parseChallengeSession } from '../features/challenge/application/challengeSession';
import { createWatermelonChallengeOutbox } from '../features/challenge/infrastructure/WatermelonChallengeOutbox';
import { createWatermelonOfflineChallengeSource } from '../features/challenge/infrastructure/WatermelonOfflineChallengeSource';
import { parsePracticeHub } from '../features/challenge/application/practiceHub';
import { createApiChallengeRepository } from '../features/challenge/infrastructure/ApiChallengeRepository';
import { createApiHomeRepository } from '../features/home/infrastructure/ApiHomeRepository';
import { createApiRoadmapRepository } from '../features/roadmap/infrastructure/ApiRoadmapRepository';
import { createApiLessonRepository } from '../features/lesson/infrastructure/ApiLessonRepository';
import { createApiFinalTestRepository } from '../features/finalTest/infrastructure/ApiFinalTestRepository';
import { createListeningUseCases } from '../features/listening/application/listeningUseCases';
import { createApiListeningRepository } from '../features/listening/infrastructure/ApiListeningRepository';
import { createWatermelonListeningContentCache, createWatermelonListeningOutbox } from '../features/listening/infrastructure/WatermelonListeningStores';
import { createApiProfileRepository } from '../features/profile/infrastructure/ApiProfileRepository';
import { createProfileUseCases, parseProfile } from '../features/profile/application/profileUseCases';
import { createApiAccountRepository } from '../features/profile/infrastructure/ApiAccountRepository';
import { createApiSocialRepository } from '../features/social/infrastructure/ApiSocialRepository';
import { createApiOnboardingRepository } from '../features/onboarding/infrastructure/ApiOnboardingRepository';
import { createApiPlacementRepository } from '../features/placement/infrastructure/ApiPlacementRepository';
import { createApiLevelRepository } from '../features/level/infrastructure/ApiLevelRepository';
import { createAccountUseCases } from '../features/profile/application/accountUseCases';
import { patchSnapshotResources, resetSnapshotResources } from './hooks/useSnapshotResource';
import { createExpoImagePicker, createExpoImageProcessor, toUploadFile } from '../core/infrastructure/image/expoImage';
import { createSocialUseCases, parseFriendsSnapshot } from '../features/social/application/socialUseCases';
import { createGamificationUseCases } from '../features/gamification/application/gamificationUseCases';
import { createStreakUseCases } from '../features/streak/application/streakUseCases';
import { createApiStreakRepository } from '../features/streak/infrastructure/ApiStreakRepository';
import { createLeaderboardUseCases, parseLeaderboard } from '../features/gamification/application/leaderboardUseCases';
import { createWatermelonAppReportOutbox } from '../features/settings/infrastructure/WatermelonAppReportOutbox';
import { createApiSettingsRepository } from '../features/settings/infrastructure/ApiSettingsRepository';
import { createApiGamificationRepository } from '../features/gamification/infrastructure/ApiGamificationRepository';
import { createApiLeaderboardRepository } from '../features/gamification/infrastructure/ApiLeaderboardRepository';
import { createSettingsUseCases } from '../features/settings/application/settingsUseCases';
import { createLevelUseCases } from '../features/level/application/levelUseCases';
import { createWatermelonLevelProgressStore } from '../features/level/infrastructure/WatermelonLevelProgressStore';
import { useSession } from './session/sessionStore';
import { onlineManager } from '@tanstack/react-query';
import { createSyncUseCases } from '../features/sync/application/syncUseCases';
import { createSyncOutbox } from '../features/sync/application/outboxRecords';
import { createApiSyncPushSource } from '../features/sync/infrastructure/ApiSyncPushSource';
import { createWatermelonDeviceIdStore } from '../features/sync/infrastructure/WatermelonDeviceIdStore';
import { createPushUseCases } from '../features/settings/application/push';
import { createExpoPushPort } from '../features/settings/infrastructure/ExpoPush';
import { createWatermelonOutboxRows } from '../features/sync/infrastructure/WatermelonOutboxRows';
import { createWatermelonSyncRejections } from '../features/sync/infrastructure/WatermelonSyncRejections';
import { applyCanonical } from '../core/application/canonical';
import { createApiSyncPullSource } from '../features/sync/infrastructure/ApiSyncPullSource';
import { createWatermelonLocalRoadmap, createWatermelonSyncStore } from '../features/sync/infrastructure/WatermelonSyncStore';
import { FEATURES, resolveDataSource, type DataSource, type FeatureName } from './config/dataSources';
import { createMockWiring } from './mockWiring';
import type { DevMockTools } from './mockWiringTypes';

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

/** Base URL chắc chắn không tới được (TLD .invalid): bản production chưa cấu hình backend thì báo lỗi mạng. */
const UNCONFIGURED_API_BASE_URL = 'http://api.not-configured.invalid/v1';
let unconfiguredClient: PelaClient | null = null;

/**
 * Client cho tính năng đã chuyển sang `Api<Feature>Repository`: backend thật khi nguồn là 'api', server giả của
 * mockWiring khi nguồn là 'mock' (chỉ bản dev). Cùng một repository và bộ chuyển DTO cho cả hai chế độ.
 */
function clientFor(feature: FeatureName): PelaClient {
  if (dataSourceOf(feature) === 'api' && apiClient) return apiClient.client;
  if (mockWiring) return mockWiring.client;
  if (apiClient) return apiClient.client;
  unconfiguredClient ??= createApiClient({
    baseUrl: UNCONFIGURED_API_BASE_URL,
    tokenStore,
    onSessionExpired: () => sessionExpiredListeners.forEach((listener) => listener()),
  }).client;
  return unconfiguredClient;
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
const syncRejections = createWatermelonSyncRejections(getDatabase);

/** Server giả và công cụ dev; null ở bản production (metro.config.js thay bằng mockWiring.stub.ts). */
const mockWiring = createMockWiring({
  mockStore,
  tokenStore,
  onSessionExpired: () => sessionExpiredListeners.forEach((listener) => listener()),
  getDatabase,
  getUseCases: () => useCases,
});

const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() || null;

/**
 * Google Sign-In cùng nguồn với `clientFor('auth')`: server giả thì dùng Google giả của mockWiring (không gọi Google thật);
 * backend thật thì dùng Google native, cần EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID và Android (thiếu hoặc iOS chưa cấu hình, GAP-134 → null,
 * nút Google tắt).
 */
function googleIdentityForAuth(): GoogleIdentityPort | null {
  const usesBackend = dataSourceOf('auth') === 'api' && apiClient !== null;
  if (!usesBackend && mockWiring) return mockWiring.googleIdentity;
  return googleWebClientId && nativeGoogleEnabled(Platform.OS, googleWebClientId) ? createNativeGoogleIdentity(googleWebClientId) : null;
}

/** Công cụ cho DevUiKit; null ở bản production. */
export const devMock: DevMockTools | null = __DEV__ ? (mockWiring?.dev ?? null) : null;

/** Chỉ dùng ở DevUiKit (__DEV__): xoá ảnh chụp Home/Roadmap để thử trạng thái chưa có dữ liệu. */
export async function clearLearningSnapshotsForDev(): Promise<void> {
  if (!__DEV__) return;
  await Promise.all([
    useCases.home.snapshots.clear(),
    useCases.roadmap.snapshots.clear(),
    useCases.challenge.clear(),
    useCases.leaderboard.clear(),
  ]);
}

/** Cùng deviceId cho đồng bộ (`POST /sync/push`) và push (`PUT /devices/{deviceId}`), như openapi yêu cầu. */
const deviceIdStore = createWatermelonDeviceIdStore(getDatabase, () => idGenerator.newId());
const settingsRepository = createApiSettingsRepository(clientFor('settings'));
const PUSH_ASKED_KEY = 'push.permissionAsked';

/** Chỉ dùng ở DevUiKit (__DEV__): xóa riêng cờ "đã hỏi quyền thông báo" để thử lại hộp hỏi quyền ở Home. */
export async function resetPushAskedForDev(): Promise<void> {
  if (!__DEV__) return;
  await (await getDatabase()).localStorage.remove(PUSH_ASKED_KEY);
}

const authUseCases = createAuthUseCases(createApiAuthRepository(clientFor('auth')), tokenStore, googleIdentityForAuth());

/** Use case của mọi tính năng, đã tiêm repository (mock hoặc API). */
export const useCases: UseCases = {
  auth: authUseCases,
  passwordResetCodes: createPasswordResetCodes(authUseCases, createMemoryResendCooldownStore()),
  onboarding: createOnboardingUseCases(createApiOnboardingRepository(clientFor('onboarding')), surveyDrafts),
  placement: createPlacementUseCases(
    createApiPlacementRepository(clientFor('placement')),
    createWatermelonPlacementProgressStore(getDatabase),
    () => Date.now(),
  ),
  home: createHomeUseCases(
    createApiHomeRepository(clientFor('home')),
    createWatermelonSnapshotStore(getDatabase, 'home.snapshot', parseHomeSummary),
  ),
  roadmap: createRoadmapUseCases(
    createApiRoadmapRepository(clientFor('roadmap')),
    createWatermelonSnapshotStore(getDatabase, 'roadmap.snapshot', parseRoadmap),
  ),
  lesson: createLessonUseCases(
    createApiLessonRepository(clientFor('lesson')),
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
    createApiFinalTestRepository(clientFor('finalTest')),
    createWatermelonFinalTestProgressStore(getDatabase),
  ),
  challenge: createChallengeUseCases(
    createApiChallengeRepository(clientFor('challenge')),
    {
      hub: createWatermelonSnapshotStore(getDatabase, 'practiceHub.snapshot', parsePracticeHub),
      session: createWatermelonSnapshotStore(getDatabase, 'challenge.session', parseChallengeSession),
      progress: createWatermelonSnapshotStore(getDatabase, 'challenge.progress', parseChallengeProgress),
      outbox: createWatermelonChallengeOutbox(getDatabase),
      // UC-21 A1, UC-22: Daily (Weekly vào Chủ nhật) sinh trên máy từ dữ liệu pull của đúng learner đang đăng nhập.
      offline: createWatermelonOfflineChallengeSource(getDatabase, async (userId) => {
        const s = useSession.getState();
        const me = s.status === 'signedIn' && s.me?.userId === userId ? s.me : null;
        const state = await createWatermelonSyncStore(getDatabase).readState();
        const config = state?.userId === userId ? state.config?.values ?? null : null;
        return {
          level: me?.cefrLevel ?? null,
          config: config && {
            dailySizeByMinutes: config.dailySizeByMinutes,
            generatorVersion: config.generatorVersion,
            weeklySizeByMinutes: config.weeklySizeByMinutes,
            weeklyMinWords: config.weeklyMinWords,
            // API-88: config lưu trước #60 thiếu hai trường này → undefined, giữ cách tính cũ.
            dailyGoalMinutes: config.dailyGoalMinutes,
            weakErrorCount: config.weakErrorCount,
          },
        };
      }),
    },
  ),
  writing: createWritingUseCases(createApiWritingRepository(clientFor('writing'))),
  // Nháp Writing lưu trên máy và đồng bộ qua outbox (UC-14, K31).
  writingDrafts: createWritingDraftUseCases(createWatermelonWritingDraftStore(getDatabase), idGenerator, () => new Date()),
  listening: createListeningUseCases(
    createApiListeningRepository(clientFor('listening')),
    { content: createWatermelonListeningContentCache(getDatabase), outbox: createWatermelonListeningOutbox(getDatabase) },
    createExpoAudioPrefetch(),
    idGenerator,
    () => new Date(),
  ),
  profile: createProfileUseCases(
    createApiProfileRepository(clientFor('profile'), toUploadFile),
    createWatermelonSnapshotStore(getDatabase, 'profile.snapshot', parseProfile),
    createExpoImageProcessor(),
  ),
  imagePicker: createExpoImagePicker(),
  account: createAccountUseCases(
    createApiAccountRepository(clientFor('account')),
    {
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
    createApiSocialRepository(clientFor('social')),
    createWatermelonSnapshotStore(getDatabase, 'friends.snapshot', parseFriendsSnapshot),
    idGenerator,
  ),
  gamification: createGamificationUseCases(createApiGamificationRepository(clientFor('gamification'))),
  streak: createStreakUseCases(createApiStreakRepository(clientFor('streak'))),
  leaderboard: createLeaderboardUseCases(createApiLeaderboardRepository(clientFor('leaderboard')), (key) =>
    createWatermelonSnapshotStore(getDatabase, `leaderboard.${key}`, parseLeaderboard),
  ),
  settings: createSettingsUseCases(settingsRepository, createWatermelonAppReportOutbox(getDatabase), idGenerator),
  push: createPushUseCases({
    push: createExpoPushPort(Platform.OS),
    devices: settingsRepository,
    deviceId: deviceIdStore,
    asked: {
      wasAsked: async () => (await (await getDatabase()).localStorage.get<unknown>(PUSH_ASKED_KEY)) === true,
      markAsked: async () => (await getDatabase()).localStorage.set(PUSH_ASKED_KEY, true),
    },
    recentNotifications: async () => (await settingsRepository.listNotifications(1, 20)).items,
    markRead: (ids) => settingsRepository.markNotificationsRead({ ids }),
    hasSession: async () => (await tokenStore.get()) !== null,
  }),
  sync: createSyncUseCases({
    source: createApiSyncPullSource(clientFor('sync')),
    // Nháp Writing bị pull đổi khi trên máy còn nội dung server chưa có: giữ thành nháp riêng và báo (UC-14 E1).
    store: createWatermelonSyncStore(getDatabase, { newId: () => idGenerator.newId(), now: () => new Date(), notices: syncRejections }),
    now: () => Date.now(),
    isOnline: () => onlineManager.isOnline(),
    push: {
      source: createApiSyncPushSource(clientFor('sync')),
      deviceId: deviceIdStore,
      outbox: createSyncOutbox(createWatermelonOutboxRows(getDatabase), {
        lesson: (userId, input, fate) => useCases.lesson.applySyncFate(userId, input, fate),
        challenge: (userId, submission, fate) => useCases.challenge.applySyncFate(userId, submission, fate),
        listening: (userId, input, fate) => useCases.listening.applySyncFate(userId, input, fate),
        report: (userId, input, fate) => useCases.settings.applyReportFate(userId, input, fate),
        writingDraft: (userId, sent, fate) =>
          applyDraftSyncFate(
            createWatermelonDraftSyncState(getDatabase),
            {
              ids: idGenerator,
              now: () => new Date(),
              submittedText: async (_userId, id) => (await useCases.writing.getSubmission(id)).submittedText,
            },
            userId,
            sent,
            fate,
          ),
      }, syncRejections),
    },
    rejections: syncRejections,
    // Đăng xuất xong me = null; người khác đăng nhập thì me đổi: lượt đồng bộ của người trước dừng lại (SEC-4).
    isCurrentUser: (userId) => {
      const s = useSession.getState();
      return s.status === 'signedIn' && s.me?.userId === userId;
    },
    onCanonical: (userId, canonical) => patchSnapshotResources(['home', 'profile'], userId, (data) => applyCanonical(data, canonical)),
    lessons: {
      readRoadmap: createWatermelonLocalRoadmap(getDatabase),
      hasContent: (userId, lessonId) => useCases.lesson.hasContent(userId, lessonId),
      prefetch: (userId, lessonId) => useCases.lesson.prefetch(userId, lessonId),
    },
  }),
  level: createLevelUseCases(
    createApiLevelRepository(clientFor('level')),
    createWatermelonLevelProgressStore(getDatabase),
    () => Date.now(),
    async () => {
      await Promise.all([
        useCases.home.snapshots.clear(),
        useCases.roadmap.snapshots.clear(),
        useCases.profile.snapshots.clear(),
        useCases.challenge.clear(),
        useCases.leaderboard.clear(),
      ]);
    },
  ),
};
