import React from 'react';
import { createBottomTabNavigator, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { getFocusedRouteNameFromRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BottomNav, type BottomNavTab } from '../../core/ui/components';
import { LeaderboardScreen } from '../../features/gamification/presentation/LeaderboardScreen';
import { ProfileScreen } from '../../features/profile/presentation/ProfileScreen';
import { HomeScreen } from '../../features/home/presentation/HomeScreen';
import { RoadmapScreen } from '../../features/roadmap/presentation/RoadmapScreen';
import { PracticeNavigator } from './PracticeNavigator';
import { hidesTabBar } from './tabBarVisibility';
import type { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

const ROUTE_TO_TAB: Record<keyof MainTabParamList, BottomNavTab> = {
  Home: 'home',
  Roadmap: 'lesson',
  Practice: 'practice',
  Leaderboard: 'leaderboard',
  Profile: 'profile',
};
const TAB_TO_ROUTE = Object.fromEntries(
  Object.entries(ROUTE_TO_TAB).map(([route, tab]) => [tab, route]),
) as Record<BottomNavTab, keyof MainTabParamList>;

/** Thanh tab dùng BottomNav của core/ui; chừa safe area dưới (thanh điều hướng Android). */
function MainTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const current = state.routes[state.index]?.name as keyof MainTabParamList | undefined;
  const focused = state.routes[state.index];
  if (focused && hidesTabBar(getFocusedRouteNameFromRoute(focused))) return null;
  return (
    <BottomNav
      active={ROUTE_TO_TAB[current ?? 'Home']}
      bottomInset={insets.bottom}
      onChange={(tab) => {
        const route = TAB_TO_ROUTE[tab];
        // tabPress để stack trong tab tự về màn gốc khi bấm lại tab đang mở.
        const target = state.routes.find((r) => r.name === route);
        const event = target ? navigation.emit({ type: 'tabPress', target: target.key, canPreventDefault: true }) : null;
        if (route !== current && !event?.defaultPrevented) navigation.navigate(route);
      }}
    />
  );
}

/** MainTabs: 5 tab theo figma-map (Trang chủ · Bài học · Luyện tập · Xếp hạng · Hồ sơ). */
export function MainTabs() {
  return (
    <Tab.Navigator tabBar={(props) => <MainTabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Roadmap" component={RoadmapScreen} />
      <Tab.Screen name="Practice" component={PracticeNavigator} />
      <Tab.Screen name="Leaderboard" component={LeaderboardScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}
