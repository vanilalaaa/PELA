/**
 * Nơi DUY NHẤT (ngoài test và các mock cũ ở `legacyMocks.ts`) được import server giả, `core/infrastructure/mock` và
 * `@pela/fixtures/mock` (luật dependency-cruiser). Bản production không có file này: metro.config.js trỏ
 * `app/mockWiring` sang `mockWiring.stub.ts` (trả null), nên server giả và công cụ dev không vào bundle.
 */
import { createApiClient } from '../core/infrastructure/http/createApiClient';
import { createFakeServer, followDevMockMode, learnerStatsPort } from '../core/infrastructure/fakeServer';
import {
  FINAL_TEST_OUTCOME_MODES,
  INITIAL_ONBOARDING,
  pickMockLatency,
  useDevFinalTestOutcome,
  useDevMockSettings,
  writeMockOnboarding,
} from '../core/infrastructure/mock';
import { registerLeaderboardHandlers } from '../features/gamification/infrastructure/mock/leaderboardHandlers';
import { registerChallengeHandlers } from '../features/challenge/infrastructure/mock/challengeHandlers';
import { registerProfileHandlers } from '../features/profile/infrastructure/mock/profileHandlers';
import { communityModel } from '../core/infrastructure/fakeServer/communityModel';
import { AUTH_FIXTURE, registerAuthHandlers } from '../features/auth/infrastructure/mock/authHandlers';
import { registerListeningHandlers } from '../features/listening/infrastructure/mock/listeningHandlers';
import { registerWritingHandlers } from '../features/writing/infrastructure/mock/writingHandlers';
import { registerRoadmapHandlers } from '../features/roadmap/infrastructure/mock/roadmapHandlers';
import { registerHomeHandlers } from '../features/home/infrastructure/mock/homeHandlers';
import { registerLessonHandlers } from '../features/lesson/infrastructure/mock/lessonHandlers';
import { registerFinalTestHandlers } from '../features/finalTest/infrastructure/mock/finalTestHandlers';
import { defineLearningScenarios, learningModel } from '../core/infrastructure/fakeServer/learningModel';
import { createWatermelonSurveyDraftStore } from '../features/onboarding/infrastructure/WatermelonSurveyDraftStore';
import { createWatermelonPlacementProgressStore } from '../features/placement/infrastructure/WatermelonPlacementProgressStore';
import { resetMockPlacement } from '../features/placement/infrastructure/MockPlacementRepository';
import { mockCurrentLevel, resetMockLevel } from '../features/level/infrastructure/MockLevelRepository';
import { createWatermelonLevelProgressStore } from '../features/level/infrastructure/WatermelonLevelProgressStore';
import { registerAccountHandlers } from '../features/profile/infrastructure/mock/accountHandlers';
import { resetMockBadges } from '../features/gamification/infrastructure/MockGamificationRepository';
import { readMockFriendIds, resetMockSocial } from '../features/social/infrastructure/MockSocialRepository';
import { registerStreakHandlers } from '../features/streak/infrastructure/mock/streakHandlers';
import { registerSettingsHandlers } from '../features/settings/infrastructure/mock/settingsHandlers';
import { resetSnapshotResources } from './hooks/useSnapshotResource';
import type { CreateMockWiring, DevMockMode } from './mockWiringTypes';

const APP_REPORT_OFFLINE_SCENARIO = 'appReport.offline';
const NETWORK_OFFLINE_SCENARIO = 'network.offline';
const MOCK_MODES: readonly DevMockMode[] = ['normal', 'error', 'empty'];

export const createMockWiring: CreateMockWiring = ({ mockStore, tokenStore, onSessionExpired, getDatabase, getUseCases }) => {
  const server = createFakeServer({ store: mockStore, latencyMs: () => pickMockLatency(Math.random()) });
  const community = communityModel(server);
  registerAuthHandlers(server, { deletionScheduledAt: async () => community.self().deletionScheduledAt, fullName: async () => community.selfName(), username: async () => community.selfUsername() });
  registerAccountHandlers(server);
  registerProfileHandlers(server, { learnerLevel: () => mockCurrentLevel(mockStore) });
  registerListeningHandlers(server);
  registerChallengeHandlers(server);
  defineLearningScenarios(server);
  registerLeaderboardHandlers(server, {
    friendIds: () => readMockFriendIds(mockStore),
    myName: async () => community.selfName(),
    // Cùng nguồn với Hồ sơ và Trang chủ (bậc hiện tại trong kho mock), để một người không hiện hai bậc khác nhau.
    myCefrLevel: () => mockCurrentLevel(mockStore),
  });
  registerSettingsHandlers(server);
  registerStreakHandlers(server);
  // Handler không giả lập được mất mạng, nên kịch bản này chặn ở tầng fetch: báo lỗi ứng dụng bị từ chối như khi offline.
  server.defineScenario({ id: APP_REPORT_OFFLINE_SCENARIO, description: 'Báo lỗi ứng dụng: mất mạng khi gửi (xếp hàng chờ)' });
  server.defineScenario({ id: NETWORK_OFFLINE_SCENARIO, description: 'Mất mạng: mọi yêu cầu tới server giả báo lỗi mạng (Bài học vào outbox)' });
  const fetchFn: typeof server.fetch = (input, init) => {
    if (server.isScenario(NETWORK_OFFLINE_SCENARIO)) return Promise.reject(new TypeError('Network request failed'));
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.includes('/app-reports') && server.isScenario(APP_REPORT_OFFLINE_SCENARIO)) return Promise.reject(new TypeError('Network request failed'));
    return server.fetch(input, init);
  };
  registerWritingHandlers(server, { learnerLevel: () => AUTH_FIXTURE.me.cefrLevel ?? null });
  // Học chính (UC-06, UC-07): một mô hình tiến độ chung cho Home, Lộ trình, Bài học và Final Test; cấp theo kho mock cấp độ.
  const learning = learningModel(server);
  const learnerLevel = () => mockCurrentLevel(mockStore);
  registerRoadmapHandlers(server, { learnerLevel, model: learning });
  registerHomeHandlers(server, { learnerLevel, model: learning });
  registerLessonHandlers(server, { learnerLevel, model: learning });
  registerFinalTestHandlers(server, { learnerLevel, model: learning });
  followDevMockMode(server, () => useDevMockSettings.getState().mode, (listener) => useDevMockSettings.subscribe(listener));
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired, fetchFn });

  return {
    client,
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
      finalTestOutcome: {
        options: FINAL_TEST_OUTCOME_MODES,
        useValue: () => [useDevFinalTestOutcome((s) => s.mode), useDevFinalTestOutcome((s) => s.setMode) as (m: string) => void],
      },
      // Về surveyPending và xoá nháp khảo sát, giữ phiên; caller tự chuyển session sang nhánh Onboarding.
      async resetOnboarding() {
        await writeMockOnboarding(mockStore, INITIAL_ONBOARDING);
        await resetMockPlacement(mockStore);
        await createWatermelonSurveyDraftStore(getDatabase).clear();
        await createWatermelonPlacementProgressStore(getDatabase).clear();
      },
      async resetLevel() {
        await resetMockLevel(mockStore);
        await createWatermelonLevelProgressStore(getDatabase).clear();
      },
      async resetProfile() {
        community.resetProfile();
        await Promise.all([resetMockBadges(mockStore), server.flush(), getUseCases().profile.snapshots.clear()]);
      },
      async resetSocial() {
        await Promise.all([resetMockSocial(mockStore), getUseCases().social.snapshots.clear(), getUseCases().profile.snapshots.clear()]);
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
