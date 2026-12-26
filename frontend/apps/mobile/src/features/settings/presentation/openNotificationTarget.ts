import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../../app/navigation/types';
import type { NotificationTarget } from '../application/notificationContent';

type Navigate = Pick<NativeStackNavigationProp<RootStackParamList>, 'navigate'>;

/**
 * Mở đích của một thông báo từ hộp thư hoặc thông báo đẩy (màn ở stack gốc). Mỗi nhánh gọi `navigate` với tên route cụ thể, không ép kiểu,
 * nên typecheck báo lỗi khi một đích không còn là route của stack gốc (vd. màn đã chuyển vào stack Luyện tập).
 */
export function openNotificationTarget(nav: Navigate, target: NotificationTarget): void {
  switch (target.route) {
    case 'Friends':
      nav.navigate('Friends', target.params);
      return;
    case 'Main':
      nav.navigate('Main', target.params);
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
