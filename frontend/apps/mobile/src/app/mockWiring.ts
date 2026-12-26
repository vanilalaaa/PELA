/**
 * Nơi DUY NHẤT (ngoài test) được import server giả, `core/infrastructure/mock` và
 * `@pela/fixtures/mock` (luật dependency-cruiser). Bản production không có file này: metro.config.js trỏ
 * `app/mockWiring` sang `mockWiring.stub.ts` (trả null), nên server giả và công cụ dev không vào bundle.
 */
import { AppState } from 'react-native';
import { createApiClient } from '../core/infrastructure/http/createApiClient';
import { createFakeServer, followDevMockMode, learnerStatsPort } from '../core/infrastructure/fakeServer';
import {
  pickMockLatency,
  useDevMockSettings,
} from '../core/infrastructure/mock';
import { registerLeaderboardHandlers } from '../features/gamification/infrastructure/mock/leaderboardHandlers';
import { registerChallengeHandlers } from '../features/challenge/infrastructure/mock/challengeHandlers';
import { registerProfileHandlers } from '../features/profile/infrastructure/mock/profileHandlers';
import { communityModel } from '../core/infrastructure/fakeServer/communityModel';
import { AUTH_FIXTURE, registerAuthHandlers } from '../features/auth/infrastructure/mock/authHandlers';
import { MOCK_GOOGLE_CASES, createMockGoogleIdentity, useMockGoogleSettings } from '../features/auth/infrastructure/mock/mockGoogleIdentity';
import { registerListeningHandlers } from '../features/listening/infrastructure/mock/listeningHandlers';
import { registerWritingHandlers } from '../features/writing/infrastructure/mock/writingHandlers';
import { registerRoadmapHandlers } from '../features/roadmap/infrastructure/mock/roadmapHandlers';
import { registerHomeHandlers } from '../features/home/infrastructure/mock/homeHandlers';
import { registerLessonHandlers } from '../features/lesson/infrastructure/mock/lessonHandlers';
import { registerFinalTestHandlers } from '../features/finalTest/infrastructure/mock/finalTestHandlers';
import { defineLevelScenarios, levelModel } from '../core/infrastructure/fakeServer/levelModel';
import { registerOnboardingHandlers } from '../features/onboarding/infrastructure/mock/onboardingHandlers';
import { defineLearningScenarios, learningModel } from '../core/infrastructure/fakeServer/learningModel';
import { createWatermelonSurveyDraftStore } from '../features/onboarding/infrastructure/WatermelonSurveyDraftStore';
import { createWatermelonPlacementProgressStore } from '../features/placement/infrastructure/WatermelonPlacementProgressStore';
import { registerPlacementHandlers } from '../features/placement/infrastructure/mock/placementHandlers';
import { registerLevelHandlers } from '../features/level/infrastructure/mock/levelHandlers';
import { createWatermelonLevelProgressStore } from '../features/level/infrastructure/WatermelonLevelProgressStore';
import { registerAccountHandlers } from '../features/profile/infrastructure/mock/accountHandlers';
import { registerBadgeHandlers } from '../features/gamification/infrastructure/mock/badgeHandlers';
import { registerSocialHandlers } from '../features/social/infrastructure/mock/socialHandlers';
import { registerStreakHandlers } from '../features/streak/infrastructure/mock/streakHandlers';
import { registerSettingsHandlers } from '../features/settings/infrastructure/mock/settingsHandlers';
import { MOCK_SYNC_CONFIG, mockSyncConfigFor, registerSyncPullHandlers } from '../features/sync/infrastructure/mock/syncPullHandlers';
import { dailySize } from '../features/challenge/application/offlineChallenge';
import { registerSyncPushHandlers } from '../features/sync/infrastructure/mock/syncPushHandlers';
import { resetSnapshotResources } from './hooks/useSnapshotResource';
import type { CreateMockWiring, DevMockMode } from './mockWiringTypes';

const APP_REPORT_OFFLINE_SCENARIO = 'appReport.offline';
const NETWORK_OFFLINE_SCENARIO = 'network.offline';
const PROFILE_RELOAD_OFFLINE_SCENARIO = 'profile.reloadOffline';
const WRITING_SUBMIT_IN_BACKGROUND_SCENARIO = 'writing.submitInBackground';
/** Chờ tới khi app rời màn hình (Home, đổi app); app đang ở nền thì xong ngay. */
function untilAppInBackground(): Promise<void> {
  return new Promise((resolve) => {
    if (AppState.currentState !== 'active') return resolve();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') return;
      sub.remove();
      resolve();
    });
  });
}
const MOCK_MODES: readonly DevMockMode[] = ['normal', 'error', 'empty'];

export const createMockWiring: CreateMockWiring = ({ mockStore, tokenStore, onSessionExpired, getDatabase, getUseCases }) => {
  // Độ trễ giả lập chờ bằng setTimeout, mà Android dừng hẹn giờ JS khi app ở nền. Mạng thật vẫn trả về lúc app ở nền, nên
  // khi đó bỏ độ trễ để server giả cư xử giống vậy.
  const server = createFakeServer({
    store: mockStore,
    latencyMs: () => (AppState.currentState === 'active' ? pickMockLatency(Math.random()) : 0),
  });
  const community = communityModel(server);
  const learning = learningModel(server);
  const levels = levelModel(server, learning);
  // Đăng nhập Google lần đầu: tài khoản mới chưa có mật khẩu (CO-6), bắt đầu từ khảo sát (UC-01 3.0 bước 3 → UC-02).
  const onNewGoogleAccount = async () => {
    levels.resetOnboarding();
    community.setGoogle(true);
    community.commit();
    await server.flush();
    await createWatermelonSurveyDraftStore(getDatabase).clear();
    await createWatermelonPlacementProgressStore(getDatabase).clear();
  };
  registerAuthHandlers(server, {
    learnerState: () => levels.me(),
    deletionScheduledAt: async () => community.self().deletionScheduledAt,
    fullName: async () => community.selfName(),
    username: async () => community.selfUsername(),
    onNewGoogleAccount,
  });
  registerAccountHandlers(server);
  registerProfileHandlers(server, { learnerLevel: async () => levels.currentLevel() });
  registerOnboardingHandlers(server, levels);
  registerPlacementHandlers(server, levels);
  registerLevelHandlers(server, levels);
  defineLevelScenarios(server);
  registerSocialHandlers(server);
  registerBadgeHandlers(server);
  registerListeningHandlers(server);
  // API-88: GET /challenge/daily và config của /sync/pull cùng theo mục tiêu phút học trong khảo sát của learner giả,
  // để phiên Daily offline và online cùng số câu như server thật.
  const goalMinutes = () => levels.state().dailyGoalMinutes ?? null;
  registerChallengeHandlers(server, {
    sizeOf: (type) => dailySize(MOCK_SYNC_CONFIG.values[type === 'weekly' ? 'weeklySizeByMinutes' : 'dailySizeByMinutes'], goalMinutes()),
  });
  defineLearningScenarios(server);
  registerLeaderboardHandlers(server, {
    // Cùng nguồn với Hồ sơ và Trang chủ (cấp hiện tại của server giả), để một người không hiện hai bậc khác nhau.
    myCefrLevel: async () => levels.currentLevel(),
  });
  registerSettingsHandlers(server);
  registerStreakHandlers(server);
  // Handler không giả lập được mất mạng, nên kịch bản này chặn ở tầng fetch: báo lỗi ứng dụng bị từ chối như khi offline.
  server.defineScenario({ id: APP_REPORT_OFFLINE_SCENARIO, description: 'Báo lỗi ứng dụng: mất mạng khi gửi (xếp hàng chờ)' });
  server.defineScenario({ id: NETWORK_OFFLINE_SCENARIO, description: 'Mất mạng: mọi yêu cầu tới server giả báo lỗi mạng (Bài học vào outbox)' });
  server.defineScenario({ id: PROFILE_RELOAD_OFFLINE_SCENARIO, description: 'Sửa hồ sơ: lưu được nhưng đọc lại hồ sơ báo lỗi mạng' });
  server.defineScenario({
    id: WRITING_SUBMIT_IN_BACKGROUND_SCENARIO,
    description: 'Writing: giữ yêu cầu nộp bài tới khi app vào nền rồi mới trả (bật cùng writing.draftDeleted để 409 về lúc app ở nền)',
  });
  const fetchFn: typeof server.fetch = (input, init) => {
    if (server.isScenario(NETWORK_OFFLINE_SCENARIO)) return Promise.reject(new TypeError('Network request failed'));
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.includes('/app-reports') && server.isScenario(APP_REPORT_OFFLINE_SCENARIO)) return Promise.reject(new TypeError('Network request failed'));
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const path = url.split('?')[0] ?? url;
    if (method === 'POST' && path.endsWith('/practice/writing/submissions') && server.isScenario(WRITING_SUBMIT_IN_BACKGROUND_SCENARIO))
      return untilAppInBackground().then(() => server.fetch(input, init));
    if (method === 'GET' && (path.endsWith('/profile/me') || path.endsWith('/account')) && server.isScenario(PROFILE_RELOAD_OFFLINE_SCENARIO))
      return Promise.reject(new TypeError('Network request failed'));
    return server.fetch(input, init);
  };
  // Cùng nguồn cấp với Home, Lộ trình (đổi cấp ở bản mock thì Writing đổi theo).
  registerWritingHandlers(server, { learnerLevel: () => levels.currentLevel(), learnerInterests: () => levels.state().interests });
  // Học chính (UC-06, UC-07): một mô hình tiến độ chung cho Home, Lộ trình, Bài học và Final Test; cấp theo server giả.
  const learnerLevel = () => levels.currentLevel();
  registerRoadmapHandlers(server, { learnerLevel, model: learning });
  registerHomeHandlers(server, { learnerLevel, model: learning });
  registerLessonHandlers(server, { learnerLevel, model: learning });
  registerFinalTestHandlers(server, { learnerLevel, model: learning });
  registerSyncPushHandlers(server);
  registerSyncPullHandlers(server, {
    model: learning,
    learnerLevel: () => (levels.me().onboardingStatus === 'done' ? levels.currentLevel() : null),
    config: () => mockSyncConfigFor(goalMinutes()),
  });
  followDevMockMode(server, () => useDevMockSettings.getState().mode, (listener) => useDevMockSettings.subscribe(listener));
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired, fetchFn });

  return {
    client,
    googleIdentity: createMockGoogleIdentity(),
    learnerStats: (userId) => learnerStatsPort(server, userId),
    issueSession() {
      const { accessToken, refreshToken } = server.sessions.issue(AUTH_FIXTURE.me.userId);
      void server.flush();
      return { accessToken, refreshToken };
    },
    dev: {
      mockMode: {
        options: MOCK_MODES,
        useValue: () => [useDevMockSettings((s) => s.mode), useDevMockSettings((s) => s.setMode)],
      },
      // Về surveyPending và xoá nháp khảo sát, giữ phiên; caller tự chuyển session sang nhánh Onboarding.
      async resetOnboarding() {
        levels.resetOnboarding();
        await server.flush();
        await createWatermelonSurveyDraftStore(getDatabase).clear();
        await createWatermelonPlacementProgressStore(getDatabase).clear();
      },
      async resetLevel() {
        levels.resetLevel();
        await server.flush();
        await createWatermelonLevelProgressStore(getDatabase).clear();
      },
      async resetProfile() {
        community.resetProfile();
        await Promise.all([server.flush(), getUseCases().profile.snapshots.clear()]);
      },
      async resetSocial() {
        community.resetSocial();
        await Promise.all([server.flush(), getUseCases().social.snapshots.clear(), getUseCases().profile.snapshots.clear()]);
      },
      async resetAccount() {
        community.resetAccount();
        community.commit();
        await server.flush();
        await getUseCases().profile.snapshots.clear();
      },
      async toggleGoogleAccount() {
        const next = !community.self().google;
        community.setGoogle(next);
        community.commit();
        await server.flush();
        await getUseCases().profile.snapshots.clear();
        resetSnapshotResources();
        return next;
      },
      googleAccount: {
        options: MOCK_GOOGLE_CASES,
        useValue: () => [useMockGoogleSettings((s) => s.value), (next) => useMockGoogleSettings.getState().set(next as (typeof MOCK_GOOGLE_CASES)[number])],
      },
      scenarios: () => server.scenarios(),
      setScenario: (id, active) => server.setScenario(id, active),
      resetFakeServer: async () => {
        server.reset();
        // Họ tên, bạn bè, huy hiệu là một phần trạng thái server giả: `server.reset()` đã đặt lại cùng lúc.
        await getUseCases().profile.snapshots.clear();
      },
    },
  };
};
