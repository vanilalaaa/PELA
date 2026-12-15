import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer, useNavigationContainerRef, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../../core/ui/theme';
import { UiKitScreen } from '../dev/UiKitScreen';
import { ActionsInputsPage } from '../dev/uikit/ActionsInputsPage';
import { DisplayPage } from '../dev/uikit/DisplayPage';
import { AuthKitPage } from '../dev/uikit/AuthKitPage';
import { DbCheckScreen } from '../dev/DbCheckScreen';
import { useSession } from '../session/sessionStore';
import { selectRootBranch } from '../session/rootBranch';
import { useSessionBootstrap } from '../session/useSessionActions';
import { useLessonOutboxSync } from '../hooks/useLessonOutboxSync';
import { ListeningClipsScreen } from '../../features/listening/presentation/ListeningClipsScreen';
import { ListeningResultScreen } from '../../features/listening/presentation/ListeningResultScreen';
import { ListeningSessionScreen } from '../../features/listening/presentation/ListeningSessionScreen';
import { ListeningTopicsScreen } from '../../features/listening/presentation/ListeningTopicsScreen';
import { useListeningOutboxSync } from '../hooks/useListeningOutboxSync';
import { StaleSessionBanner } from '../session/StaleSessionBanner';
import { AuthNavigator } from './AuthNavigator';
import { MainTabs } from './MainTabs';
import { OnboardingNavigator } from './OnboardingNavigator';
import { SettingsScreen } from './screens/SettingsScreen';
import * as P from './screens/placeholders';
import { FinalTestIntroScreen } from '../../features/finalTest/presentation/FinalTestIntroScreen';
import { FinalTestSessionScreen } from '../../features/finalTest/presentation/FinalTestSessionScreen';
import { FinalTestResultScreen } from '../../features/finalTest/presentation/FinalTestResultScreen';
import { FriendsScreen } from '../../features/social/presentation/FriendsScreen';
import { UserProfileScreen } from '../../features/social/presentation/UserProfileScreen';
import { ReportUserScreen } from '../../features/social/presentation/ReportUserScreen';
import { BlockedUsersScreen } from '../../features/social/presentation/BlockedUsersScreen';
import { BadgesScreen } from '../../features/gamification/presentation/BadgesScreen';
import { ChangePasswordScreen } from '../../features/profile/presentation/ChangePasswordScreen';
import { ChangeEmailScreen } from '../../features/profile/presentation/ChangeEmailScreen';
import { RecoverPasswordOtpScreen, RecoverPasswordResetScreen } from '../../features/profile/presentation/RecoverPasswordScreens';
import { DeleteAccountScreen, DeleteConfirmScreen } from '../../features/profile/presentation/DeleteAccountScreens';
import { EditProfileScreen } from '../../features/profile/presentation/EditProfileScreen';
import { ChangeLevelScreen } from '../../features/level/presentation/ChangeLevelScreen';
import { LevelUpIntroScreen } from '../../features/level/presentation/LevelUpIntroScreen';
import { LevelUpTestScreen } from '../../features/level/presentation/LevelUpTestScreen';
import { LevelUpResultScreen } from '../../features/level/presentation/LevelUpResultScreen';
import { LessonScreen } from '../../features/lesson/presentation/LessonScreen';
import { LessonResultScreen } from '../../features/lesson/presentation/LessonResultScreen';
import { WritingHubScreen } from '../../features/writing/presentation/WritingHubScreen';
import { WritingComposeScreen } from '../../features/writing/presentation/WritingComposeScreen';
import { WritingGradingScreen } from '../../features/writing/presentation/WritingGradingScreen';
import { WritingResultScreen } from '../../features/writing/presentation/WritingResultScreen';
import { createDevNavigationLog } from './devNavigationLog';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * Deep link `pela://…`. Thông báo đẩy mở theo bảng FLOW-12 (docs/ui/flow-review.md); route chỉ
 * khớp khi đang ở nhánh tương ứng (vd. đã đăng nhập). Route dev chỉ có ở bản dev.
 */
const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ['pela://'],
  config: {
    screens: {
      Auth: { screens: { Welcome: 'welcome', Login: 'login', Register: 'register' } },
      Main: {
        screens: { Home: 'home', Roadmap: 'roadmap', Practice: 'practice', Leaderboard: 'leaderboard', Profile: 'profile' },
      },
      ChallengeSession: 'challenge/:type',
      FinalTestIntro: 'final-test/:topicId',
      WritingResult: 'writing/result/:submissionId',
      Streak: 'streak',
      NotificationInbox: 'notifications',
      DevUiKit: 'dev/ui-kit',
      DevUiKitActions: 'dev/ui-kit/actions',
      DevUiKitDisplay: 'dev/ui-kit/display',
      DevUiKitAuth: 'dev/ui-kit/auth',
      DevDbCheck: 'dev/db-check',
    },
  },
};

function SplashScreen() {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.bgCanvas }}>
      <ActivityIndicator color={theme.colors.bgPrimary} />
    </View>
  );
}

/**
 * Điều hướng gốc. Nhánh theo phiên: đang khởi động → Splash; chưa đăng nhập → AuthStack;
 * đăng nhập nhưng chưa xong onboarding → OnboardingStack; còn lại → MainTabs + các route toàn màn.
 */
export function RootNavigator() {
  const { t } = useTranslation();
  const theme = useTheme();
  useSessionBootstrap();
  useLessonOutboxSync();
  useListeningOutboxSync();
  const navigationRef = useNavigationContainerRef<RootStackParamList>();
  const [navLog] = React.useState(createDevNavigationLog);
  const branch = selectRootBranch(
    useSession((s) => s.status),
    useSession((s) => s.onboardingDone),
  );
  const title = (name: keyof RootStackParamList) => ({ title: t(`nav.title.${name}`) });

  return (
    <StaleSessionBanner>
    <NavigationContainer
      ref={navigationRef}
      linking={linking}
      onReady={() => navLog.onReady(navigationRef.getRootState())}
      onStateChange={(state) => navLog.onStateChange(state)}
      theme={{
        dark: false, // Figma chưa có dark mode — xem core/ui/theme/tokens.ts
        colors: {
          primary: theme.colors.bgPrimary,
          background: theme.colors.bgCanvas,
          card: theme.colors.bgSurface,
          text: theme.colors.textPrimary,
          border: theme.colors.borderDefault,
          notification: theme.colors.warnFg,
        },
        fonts: {
          // Mỗi family đã là một độ đậm riêng (xem tokens.ts), nên fontWeight để '400'.
          regular: { fontFamily: theme.typography.fontFamily.nunitoSemiBold, fontWeight: '400' },
          medium: { fontFamily: theme.typography.fontFamily.nunitoBold, fontWeight: '400' },
          bold: { fontFamily: theme.typography.fontFamily.balooBold, fontWeight: '400' },
          heavy: { fontFamily: theme.typography.fontFamily.balooExtraBold, fontWeight: '400' },
        },
      }}
    >
      <Stack.Navigator>
        {branch === 'splash' ? (
          <Stack.Screen name="Splash" component={SplashScreen} options={{ headerShown: false }} />
        ) : branch === 'auth' ? (
          <Stack.Screen name="Auth" component={AuthNavigator} options={{ headerShown: false }} />
        ) : branch === 'onboarding' ? (
          <Stack.Screen name="Onboarding" component={OnboardingNavigator} options={{ headerShown: false }} />
        ) : (
          <Stack.Group>
            <Stack.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
            <Stack.Screen name="LessonSession" component={LessonScreen} options={{ headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="LessonResult" component={LessonResultScreen} options={{ headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="FinalTestIntro" component={FinalTestIntroScreen} options={{ headerShown: false }} />
            <Stack.Screen name="FinalTestSession" component={FinalTestSessionScreen} options={{ headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="FinalTestResult" component={FinalTestResultScreen} options={{ headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="ChallengeSession" component={P.ChallengeSessionScreen} options={title('ChallengeSession')} />
            <Stack.Screen name="ListeningTopics" component={ListeningTopicsScreen} options={{ headerShown: false }} />
            <Stack.Screen name="ListeningClips" component={ListeningClipsScreen} options={{ headerShown: false }} />
            <Stack.Screen name="ListeningSession" component={ListeningSessionScreen} options={{ headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="ListeningResult" component={ListeningResultScreen} options={{ headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="WritingHub" component={WritingHubScreen} options={title('WritingHub')} />
            <Stack.Screen name="WritingCompose" component={WritingComposeScreen} options={title('WritingCompose')} />
            <Stack.Screen name="WritingGrading" component={WritingGradingScreen} options={title('WritingGrading')} />
            <Stack.Screen name="WritingResult" component={WritingResultScreen} options={title('WritingResult')} />
            <Stack.Screen name="Streak" component={P.StreakScreen} options={title('Streak')} />
            <Stack.Screen name="Badges" component={BadgesScreen} options={title('Badges')} />
            <Stack.Screen name="ProgressReport" component={P.ProgressReportScreen} options={title('ProgressReport')} />
            <Stack.Screen name="Friends" component={FriendsScreen} options={title('Friends')} />
            <Stack.Screen name="UserProfile" component={UserProfileScreen} options={{ headerShown: false }} />
            <Stack.Screen name="Settings" component={SettingsScreen} options={title('Settings')} />
            <Stack.Screen name="NotificationSettings" component={P.NotificationSettingsScreen} options={title('NotificationSettings')} />
            <Stack.Screen name="NotificationInbox" component={P.NotificationInboxScreen} options={title('NotificationInbox')} />
            <Stack.Screen name="BlockedUsers" component={BlockedUsersScreen} options={title('BlockedUsers')} />
            <Stack.Screen name="EditProfile" component={EditProfileScreen} options={title('EditProfile')} />
            <Stack.Screen name="ChangePassword" component={ChangePasswordScreen} options={title('ChangePassword')} />
            <Stack.Screen name="ChangeEmail" component={ChangeEmailScreen} options={title('ChangeEmail')} />
            <Stack.Screen name="RecoverPasswordOtp" component={RecoverPasswordOtpScreen} options={{ headerShown: false }} />
            <Stack.Screen name="RecoverPasswordReset" component={RecoverPasswordResetScreen} options={{ headerShown: false }} />
            <Stack.Screen name="DeleteAccount" component={DeleteAccountScreen} options={title('DeleteAccount')} />
            <Stack.Screen name="DeleteAccountConfirm" component={DeleteConfirmScreen} options={title('DeleteAccountConfirm')} />
            <Stack.Screen name="ChangeLevel" component={ChangeLevelScreen} options={title('ChangeLevel')} />
            <Stack.Screen name="LevelUpIntro" component={LevelUpIntroScreen} options={{ headerShown: false }} />
            <Stack.Screen name="LevelUpTest" component={LevelUpTestScreen} options={{ headerShown: false, gestureEnabled: false }} />
            <Stack.Screen name="LevelUpResult" component={LevelUpResultScreen} options={{ headerShown: false, gestureEnabled: false }} />
            <Stack.Group screenOptions={{ presentation: 'modal' }}>
              <Stack.Screen name="ReportUser" component={ReportUserScreen} options={{ headerShown: false }} />
              <Stack.Screen name="RateApp" component={P.RateAppScreen} options={title('RateApp')} />
              <Stack.Screen name="ReportProblem" component={P.ReportProblemScreen} options={title('ReportProblem')} />
            </Stack.Group>
          </Stack.Group>
        )}
        {/* Màn dev để so UI Kit với Figma; vào được ở mọi nhánh, không đăng ký ở bản release. */}
        {__DEV__ ? (
          <Stack.Group>
            <Stack.Screen name="DevUiKit" component={UiKitScreen} options={{ title: t('uiKit.title') }} />
            <Stack.Screen name="DevUiKitActions" component={ActionsInputsPage} options={{ title: t('uiKit.actionsTitle') }} />
            <Stack.Screen name="DevUiKitDisplay" component={DisplayPage} options={{ title: t('uiKit.displayTitle') }} />
            <Stack.Screen name="DevUiKitAuth" component={AuthKitPage} options={{ title: t('uiKit.authTitle') }} />
            <Stack.Screen name="DevDbCheck" component={DbCheckScreen} options={{ title: t('dbCheck.title') }} />
          </Stack.Group>
        ) : null}
      </Stack.Navigator>
    </NavigationContainer>
    </StaleSessionBanner>
  );
}
