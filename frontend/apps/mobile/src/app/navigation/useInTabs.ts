import { useContext } from 'react';
import { BottomTabBarHeightContext } from '@react-navigation/bottom-tabs';

/**
 * Cạnh safe area của màn trong stack Luyện tập: trong tab thì BottomNav đã chừa đáy; khi mở ngoài tab
 * (PracticeDetour) màn phải tự chừa thanh điều hướng Android.
 */
export function useInTabs(): boolean {
  return useContext(BottomTabBarHeightContext) !== undefined;
}
