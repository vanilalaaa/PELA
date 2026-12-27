import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { PracticeHubScreen } from '../../features/challenge/presentation/PracticeHubScreen';
import { ListeningClipsScreen } from '../../features/listening/presentation/ListeningClipsScreen';
import { ListeningResultScreen } from '../../features/listening/presentation/ListeningResultScreen';
import { ListeningSessionScreen } from '../../features/listening/presentation/ListeningSessionScreen';
import { ListeningTopicsScreen } from '../../features/listening/presentation/ListeningTopicsScreen';
import { WritingComposeScreen } from '../../features/writing/presentation/WritingComposeScreen';
import { WritingGradingScreen } from '../../features/writing/presentation/WritingGradingScreen';
import { WritingHubScreen } from '../../features/writing/presentation/WritingHubScreen';
import { WritingResultScreen } from '../../features/writing/presentation/WritingResultScreen';
import type { PracticeStackParamList } from './types';

const Stack = createNativeStackNavigator<PracticeStackParamList>();

/**
 * Stack của tab Luyện tập: 35 Practice Hub → Luyện nghe (37, 38) và Luyện viết (39–41). Nằm trong tab để màn chọn bài và
 * Hub có BottomNav như Figma; màn làm bài và kết quả ẩn thanh tab (tabBarVisibility).
 */
export function PracticeNavigator() {
  const { t } = useTranslation();
  const title = (name: keyof PracticeStackParamList) => ({ title: t(`nav.title.${name}`) });
  return (
    <Stack.Navigator>
      <Stack.Screen name="PracticeHome" component={PracticeHubScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ListeningTopics" component={ListeningTopicsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ListeningClips" component={ListeningClipsScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ListeningSession" component={ListeningSessionScreen} options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="ListeningResult" component={ListeningResultScreen} options={{ headerShown: false, gestureEnabled: false }} />
      <Stack.Screen name="WritingHub" component={WritingHubScreen} options={title('WritingHub')} />
      <Stack.Screen name="WritingCompose" component={WritingComposeScreen} options={title('WritingCompose')} />
      <Stack.Screen name="WritingGrading" component={WritingGradingScreen} options={title('WritingGrading')} />
      <Stack.Screen name="WritingResult" component={WritingResultScreen} options={title('WritingResult')} />
    </Stack.Navigator>
  );
}
