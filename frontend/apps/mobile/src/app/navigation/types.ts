/**
 * Khai báo route cho toàn app, theo bảng route trong docs/ui/flow-review.md. Dùng React Navigation
 * (native-stack + bottom-tabs) — quyết định đã chốt, KHÔNG đổi sang Expo Router (AGENTS.md mobile).
 * Params có kiểu; id do server hoặc client cấp. Màn kết quả của một phiên là state trong route phiên.
 */
import type { NavigatorScreenParams } from '@react-navigation/native';
import type { CefrLevel } from '../../domain/types';
import type { SurveyAnswers } from '../../features/onboarding/application/types';
import type { HubTab } from '../../features/writing/application/hubTabs';
import type { ListeningResult } from '../../features/listening/application/types';

/** AuthStack (UC-01): 01 Welcome, 02/03 Register, 04 Verify Email, 05/06 Login, 44b–44d quên mật khẩu. */
export type AuthStackParamList = {
  Welcome: undefined;
  /** `email` điền sẵn; `passwordReset` = vừa đặt lại mật khẩu xong (hiện thông báo). */
  Login: { email?: string; passwordReset?: boolean } | undefined;
  Register: { fullName?: string } | undefined;
  VerifyEmail: { email: string; fullName?: string };
  /** `source`: mở từ Login (nhập email) hay Cài đặt (email đã biết, U12 — chưa dựng). */
  ForgotPassword: { email?: string; source: 'login' | 'settings' };
  /** `notice`: 44b nhận 429 OTP_RESEND_TOO_SOON (vừa xin mã) nên mở 44c kèm câu báo và đếm ngược. */
  ForgotPasswordOtp: { email: string; notice?: 'resendTooSoon' };
  /** `expiresAt`: ISO, hạn phiên đặt lại tính từ `expiresIn` server trả. */
  ResetPassword: { resetToken: string; email: string; expiresAt: string };
};

/** OnboardingStack (UC-02, UC-03): 09.1–09.5 Survey, 10 Analyzing, 11–15 Placement. */
export type OnboardingStackParamList = {
  Survey: undefined;
  /** 10: câu trả lời 5 câu, gửi khi mở màn. */
  SurveyAnalyzing: { answers: SurveyAnswers };
  PlacementIntro: { orientedLevel: CefrLevel };
  /** 12: lượt đang làm đọc từ tiến độ lưu trên máy. */
  PlacementTest: undefined;
  /** 13 đạt · 14 xếp bậc đề xuất · 15 bắt đầu ở A1 (khảo sát ra A1 hoặc "Bắt đầu từ đầu"). */
  PlacementResult: {
    kind: 'passed' | 'lower' | 'a1';
    placedLevel: CefrLevel;
    score?: number;
    correctCount?: number;
    totalQuestions?: number;
  };
};

/** MainTabs — 5 tab theo figma-map: 16 Home, 17 Roadmap, 35 Practice Hub, 27 Leaderboard, 28 Profile. */
export type MainTabParamList = {
  Home: undefined;
  /** `topicId`: Topic mở sẵn khi vào từ Home. */
  Roadmap: { topicId?: string } | undefined;
  Practice: NavigatorScreenParams<PracticeStackParamList> | undefined;
  Leaderboard: undefined;
  Profile: undefined;
};

/**
 * Mở nháp đã lưu (`draftId`) hoặc bài mới. Bài mới mang theo nguyên đề đã chọn (không có endpoint lấy đề theo id);
 * thiếu `prompt` là viết tự do.
 */
export type WritingComposeParams = {
  draftId?: string;
  prompt?: WritingPromptChoice;
  topic?: string;
  /** Lượt chấm Hub vừa tải (API-54); Soạn bài chỉ mở từ Hub. */
  quota?: GradingQuota;
};

import type { FinalTestResult, FinalTestStatus } from '../../features/finalTest/application/types';
import type { GradingQuota } from '../../features/writing/application/quota';
import type { WritingPromptChoice } from '../../features/writing/application/types';
import type { LevelUpResult } from '../../features/level/application/types';

/** Stack của tab Luyện tập (35 → 37, 38 Luyện nghe; 39–41 Luyện viết). */
export type PracticeStackParamList = {
  PracticeHome: undefined;
  ListeningTopics: undefined;
  ListeningClips: { topic: string };
  ListeningSession: { clipId: string };
  /**
   * `result` null: bài đã vào outbox (chưa có mạng hoặc server lỗi), màn hiện số câu đúng tạm (`provisional`) và nhận kết
   * quả chấm khi đồng bộ xong. Sao chỉ do server tính (BR-23).
   */
  ListeningResult: { clipId: string; topic: string; sessionId: string; result: ListeningResult | null; provisional: { correct: number; total: number } | null };
  /**
   * `notice`: toast một lần khi quay về (vd. rời Soạn bài mà nháp chưa lưu được). `tab`: mở tab này (Kết quả → Bài đã
   * nộp; Làm bài khác, Để sau → Đề bài); thiếu thì mở tab chọn lần trước.
   */
  WritingHub: { notice?: 'draftNotSaved'; tab?: HubTab } | undefined;
  WritingCompose: WritingComposeParams;
  WritingGrading: { submissionId: string };
  WritingResult: { submissionId: string };
};

export type LessonResultParams = {
  lessonId: string;
  lessonOrder: number;
  sessionId: string;
  from?: 'home' | 'roadmap';
  correct: number;
  total: number;
  provisionalStars: number;
  /** Đếm số mục theo dạng (thẻ, trắc nghiệm, nghe, ghép chữ, điền từ). */
  kinds: { card: number; mcq: number; listen_choose: number; spelling: number; fill_blank: number };
};

export type RootStackParamList = {
  Splash: undefined;
  Auth: NavigatorScreenParams<AuthStackParamList> | undefined;
  Onboarding: NavigatorScreenParams<OnboardingStackParamList> | undefined;
  Main: NavigatorScreenParams<MainTabParamList> | undefined;
  /** Stack Luyện tập mở đè lên màn hiện tại (26c "cách khác"), Back quay lại màn đó; không có BottomNav. */
  PracticeDetour: NavigatorScreenParams<PracticeStackParamList>;
  // Phiên học toàn màn (ẩn BottomNav).
  /** `from`: màn mở bài, để nút cuối ở 24 quay về đúng chỗ (FLOW-14). */
  LessonSession: { lessonId: string; from?: 'home' | 'roadmap' };
  LessonResult: LessonResultParams;
  FinalTestIntro: { topicId: string };
  FinalTestSession: { topicId: string };
  /** `result` null: vào thẳng 26c khi Final Test đang khoá. */
  FinalTestResult: { topicId: string; result: FinalTestResult | null; status: FinalTestStatus };
  ChallengeSession: { type: 'daily' | 'weekly' };
  // Hồ sơ, xã hội, gamification.
  Streak: undefined;
  Badges: undefined;
  ProgressReport: { from?: string; to?: string } | undefined;
  /** `tab`: mở thẳng tab Lời mời (từ chấm đỏ ở 28). */
  Friends: { tab?: 'friends' | 'requests' } | undefined;
  /** `reported`: vừa gửi báo cáo xong → hiện toast kèm "Chặn người này" (UC-26). */
  UserProfile: { userId: string; reported?: boolean };
  ReportUser: { userId: string; name: string };
  // Cài đặt.
  /** `notice`: thông báo hiện khi quay về từ màn tài khoản (44, 45). */
  Settings: { notice?: 'passwordChanged' | 'learningProfileSaved' } | undefined;
  NotificationSettings: undefined;
  NotificationInbox: undefined;
  About: undefined;
  Help: undefined;
  BlockedUsers: undefined;
  EditProfile: undefined;
  ChangePassword: undefined;
  /** Quên mật khẩu hiện tại (từ 44): nhập mã rồi đặt mật khẩu mới, không đăng xuất. */
  RecoverPasswordOtp: { email: string; notice?: 'resendTooSoon' };
  RecoverPasswordReset: { resetToken: string; email: string; expiresAt: string };
  ChangeEmail: undefined;
  DeleteAccount: undefined;
  DeleteAccountConfirm: undefined;
  ChangeLevel: undefined;
  /** Hồ sơ học tập: sửa câu trả lời khảo sát sau onboarding (Onboarding.Profile.Store). */
  SurveyEdit: undefined;
  LevelUpIntro: { target: CefrLevel };
  /** Lượt đang làm đọc từ máy (server cấp khi bắt đầu). */
  LevelUpTest: undefined;
  LevelUpResult: { result: LevelUpResult };
  RateApp: undefined;
  ReportProblem: { questionId?: string; clipId?: string } | undefined;
  // Màn dev — chỉ đăng ký khi __DEV__.
  DevUiKit: undefined;
  DevUiKitActions: undefined;
  DevUiKitDisplay: undefined;
  DevUiKitAuth: undefined;
  DevDbCheck: undefined;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
