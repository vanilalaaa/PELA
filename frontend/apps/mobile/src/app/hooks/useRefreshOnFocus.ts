import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { createAutoRefresh } from '../../core/application/autoRefresh';

/**
 * Tải lại màn không có ảnh chụp khi màn được focus và khi app quay về từ nền lúc màn đang hiện; bỏ qua nếu vừa tải thành công
 * trong `AUTO_REFRESH_MIN_INTERVAL_MS`. `load` trả `false` hoặc ném lỗi khi tải không được. Màn tự giữ dữ liệu đang có trong lúc
 * tải lại (không chuyển về trạng thái đang tải). Trả `refresh` để làm mới chủ động (nút thử lại), không bị giới hạn.
 */
export function useRefreshOnFocus(load: () => Promise<boolean | void>): { refresh: () => Promise<void> } {
  // Giữ nguyên giữa các lần render: `load` đổi (vd. mạng đổi) không làm mất mốc lần tải gần nhất.
  const [refresher] = useState(() => createAutoRefresh());

  useFocusEffect(
    useCallback(() => {
      void refresher.auto(load);
      const sub = AppState.addEventListener('change', (next) => {
        if (next === 'active') void refresher.auto(load);
      });
      return () => sub.remove();
    }, [refresher, load]),
  );

  const refresh = useCallback(() => refresher.force(load), [refresher, load]);
  return { refresh };
}
