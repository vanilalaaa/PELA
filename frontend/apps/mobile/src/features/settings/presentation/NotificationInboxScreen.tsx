import React, { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Avatar, Badge, Button, IconCircle, Mascot, Screen, ScreenHeader, Toast } from '../../../core/ui/components';
import { PelaIcon } from '../../../core/ui/icons';
import { avatarToneFor } from '../../../core/ui/logic/avatarTone';
import { formatDateTime } from '../../../core/ui/logic/dateFormat';
import { useTheme } from '../../../core/ui/theme';
import type { RootStackParamList } from '../../../app/navigation/types';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { describeNotification, type NotificationContent } from '../application/notificationContent';
import type { AppNotification } from '../application/types';
import { openNotificationTarget } from './openNotificationTarget';
import { useNotificationInboxViewModel } from './useNotificationInboxViewModel';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const ICONS: Record<NotificationContent['kind'], 'Bell' | 'Chat' | 'Star' | 'Info' | 'Leaderboard' | 'Profile'> = {
  friend_request: 'Profile',
  friend_accepted: 'Profile',
  friend_overtake: 'Leaderboard',
  writing_graded: 'Chat',
  badge_earned: 'Star',
  new_content: 'Info',
  level_completed: 'Leaderboard',
  generic: 'Bell',
};

/** Hộp thư thông báo (GAP-14, FLOW-12; UC-27 A1). Nội dung dựng ở client từ loại, payload và người gửi (API-51). */
export function NotificationInboxScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const [toast, setToast] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const onActionFailed = useCallback(() => {
    setToast(t('settings.inbox.actionFailed'));
    setNonce((n) => n + 1);
  }, [t]);
  const vm = useNotificationInboxViewModel(onActionFailed);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const showNewer = async () => {
    if (await vm.showNewer()) scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const text = (c: NotificationContent): string => {
    const name = c.params.name ?? t('settings.inbox.someone');
    const suffix = (c.kind === 'level_completed' || c.kind === 'new_content') && !c.params.level ? '_nolevel' : '';
    return t(`settings.inbox.type.${c.kind}${suffix}`, { name, level: c.params.level, nextLevel: c.params.nextLevel });
  };

  const open = (n: AppNotification, c: NotificationContent) => {
    vm.markRead(n.notificationId);
    if (c.target) openNotificationTarget(nav, c.target);
  };

  const renderRow = (n: AppNotification, divider: boolean) => {
    const c = describeNotification(n);
    const unread = !n.readAt;
    const body = text(c);
    const when = formatDateTime(n.createdAt, i18n.language) ?? '';
    return (
      <Pressable
        key={n.notificationId}
        onPress={() => open(n, c)}
        accessibilityRole="button"
        accessibilityLabel={`${unread ? t('settings.inbox.unread') + ', ' : ''}${body}, ${when}`}
        testID={`inbox-item-${n.notificationId}`}
        style={({ pressed }) => [
          styles.row,
          divider ? [styles.divider, { borderTopColor: theme.colors.bgSurfaceAlt }] : null,
          unread ? { backgroundColor: theme.componentColors.tint.blue } : null,
          pressed ? { opacity: theme.motion.pressOpacity } : null,
        ]}
      >
        {c.hasActor && n.actor ? (
          <Avatar name={n.actor.fullName ?? n.actor.username ?? t('settings.inbox.someone')} size={44} tone={avatarToneFor(n.actor.fullName ?? n.actor.username ?? '')} source={n.actor.avatarUrl ? { uri: n.actor.avatarUrl } : undefined} />
        ) : (
          <IconCircle size="md" tone={unread ? 'blue' : 'neutral'} renderIcon={() => <PelaIcon name={ICONS[c.kind]} />} />
        )}
        <View style={styles.flex}>
          <Text style={[unread ? theme.typeScale.bodyStrong : theme.typeScale.body, { color: theme.colors.textPrimary }]}>{body}</Text>
          <Text style={[theme.typeScale.caption, { color: theme.colors.textTertiary }]}>{when}</Text>
        </View>
        {unread ? <Badge /> : null}
      </Pressable>
    );
  };

  return (
    <View style={styles.flex}>
      <Screen contentStyle={styles.content} onScrollView={(v) => (scrollRef.current = v)}>
        <ScreenHeader
          onBack={() => nav.goBack()}
          backLabel={t('common.back')}
          title={t('nav.title.NotificationInbox')}
          titleSize="h1"
          inset
          testID="inbox-back"
          trailing={
            vm.status === 'ready' && vm.unread > 0 ? (
              <Button size="sm" variant="ghost" label={t('settings.inbox.markAll')} onPress={vm.markAllRead} testID="inbox-mark-all" />
            ) : undefined
          }
        />
        {vm.status === 'loading' || vm.status === 'offline' || vm.status === 'network' || vm.status === 'unknown' ? (
          <LearningStateView kind={vm.status} onRetry={vm.retry} offlineBody={t('settings.offlineBody')} />
        ) : vm.items.length === 0 ? (
          <View style={styles.empty} testID="inbox-empty">
            <Mascot pose="comfort" width={120} />
            <Text style={[theme.typeScale.h2, styles.center, { color: theme.colors.textPrimary }]}>{t('settings.inbox.emptyTitle')}</Text>
            <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{t('settings.inbox.emptyBody')}</Text>
          </View>
        ) : (
          <>
            {vm.hasNewer ? (
              <View style={styles.newer}>
                <Button size="sm" variant="soft" label={t('settings.inbox.showNewer')} loading={vm.loadingNewer} onPress={() => void showNewer()} testID="inbox-show-newer" />
              </View>
            ) : null}
            <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface, borderRadius: theme.radii.answer }]}>
              {vm.items.map((n, i) => renderRow(n, i > 0))}
            </View>
            {vm.hasMore ? <Button variant="soft" label={t('settings.inbox.loadMore')} loading={vm.loadingMore} onPress={vm.loadMore} fullWidth testID="inbox-load-more" /> : null}
          </>
        )}
      </Screen>
      <Toast message={toast} tone="warn" nonce={nonce} onHide={() => setToast(null)} testID="inbox-toast" />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { gap: 16 },
  card: { overflow: 'hidden' },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 16, paddingVertical: 12 },
  newer: { alignItems: 'center' },
  empty: { alignItems: 'center', gap: 12, paddingTop: 32 },
  center: { textAlign: 'center' },
});
