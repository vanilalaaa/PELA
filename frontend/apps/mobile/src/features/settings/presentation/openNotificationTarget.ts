import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { toMainTab } from '../../../app/navigation/crossTab';
import type { RootStackParamList } from '../../../app/navigation/types';
import type { NotificationTarget } from '../application/notificationContent';

export type NotificationNavigator = Pick<NativeStackNavigationProp<RootStackParamList>, 'navigate' | 'popTo'>;

/**
 * Mở đích của một thông báo từ hộp thư hoặc thông báo đẩy (màn ở stack gốc). Mỗi nhánh gọi `navigate` với tên route cụ thể,
 * không ép kiểu, nên typecheck báo lỗi khi một đích không còn là route của stack gốc (vd. màn đã chuyển vào stack Luyện tập).
 * Đích là một tab (Bảng xếp hạng, Lộ trình) thì `popTo` về bộ tab đang có thay vì chồng thêm bộ tab mới: gỡ các màn phía trên
 * (hộp thư, màn đang mở khi chạm push), Back ở tab đó về Trang chủ (GAP-143). Màn có thay đổi chưa lưu vẫn hỏi trước khi bị
 * gỡ (`beforeRemove`).
 */
export function openNotificationTarget(nav: NotificationNavigator, target: NotificationTarget): void {
  switch (target.route) {
    case 'Friends':
      nav.navigate('Friends', target.params);
      return;
    case 'Main':
      nav.popTo(...toMainTab(target.params));
      return;
    case 'PracticeDetour':
      nav.navigate('PracticeDetour', target.params);
      return;
    case 'Badges':
      nav.navigate('Badges');
      return;
    case 'ChallengeSession':
      nav.navigate('ChallengeSession', target.params);
      return;
    case 'Streak':
      nav.navigate('Streak');
      return;
    case 'NotificationInbox':
      nav.navigate('NotificationInbox');
      return;
    default: {
      const unknownTarget: never = target;
      return unknownTarget;
    }
  }
}
