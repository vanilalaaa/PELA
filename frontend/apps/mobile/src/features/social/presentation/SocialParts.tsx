import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Avatar, RankBadge, Toast, type RankTier } from '../../../core/ui/components';
import { avatarToneFor } from '../../../core/ui/logic/avatarTone';
import { CEFR_TIER } from '../../../core/ui/logic/cefrTier';
import { useTheme } from '../../../core/ui/theme';
import type { UserCard } from '../application/types';
import type { ToastKey } from './useSocialViewModels';

/** Hàng người dùng (FriendRow 582:14289): avatar + tên + huy chương bậc + @id + phần đuôi (nút theo ngữ cảnh). */
export function UserRow({
  card,
  trailing,
  below,
  onPress,
  testID,
}: {
  card: UserCard;
  trailing?: React.ReactNode;
  /** Hàng nút bên dưới (Chấp nhận / Từ chối). */
  below?: React.ReactNode;
  onPress?: () => void;
  testID?: string;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const tier = card.cefrLevel ? t(`cefr.tier.${card.cefrLevel}`) : '';
  const identity = (
    <View style={styles.identity}>
      <Avatar name={card.fullName} size={44} tone={avatarToneFor(card.fullName)} source={card.avatarUrl ? { uri: card.avatarUrl } : undefined} />
      <View style={styles.flex}>
        <View style={styles.nameRow}>
          <Text style={[theme.typeScale.bodyStrong, styles.name, { color: theme.colors.textPrimary }]} numberOfLines={1}>
            {card.fullName}
          </Text>
          {card.cefrLevel ? <RankBadge tier={CEFR_TIER[card.cefrLevel] as RankTier} width={20} /> : null}
        </View>
        {card.username ? (
          <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]} numberOfLines={1}>
            @{card.username}
          </Text>
        ) : null}
      </View>
    </View>
  );
  return (
    <View style={styles.row} testID={testID}>
      <View style={styles.top}>
        {onPress ? (
          <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={t('friends.a11yRow', { name: card.fullName, tier, username: card.username ?? '' })}
            style={styles.flex}
          >
            {identity}
          </Pressable>
        ) : (
          <View style={styles.flex} accessible accessibilityLabel={t('friends.a11yRow', { name: card.fullName, tier, username: card.username ?? '' })}>
            {identity}
          </View>
        )}
        {trailing}
      </View>
      {below}
    </View>
  );
}

/** Card trắng bo 20 chứa danh sách hàng (Figma 661:21173), có đường kẻ giữa các hàng. */
export function RowCard({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  const rows = React.Children.toArray(children);
  return (
    <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
      {rows.map((c, i) => (
        <View key={i} style={i > 0 ? [styles.divider, { borderTopColor: theme.colors.bgSurfaceAlt }] : null}>
          {c}
        </View>
      ))}
    </View>
  );
}

/** Lỗi có câu riêng ở `friends.error.*`; loại khác dùng câu chung. */
const TOAST_ERRORS: readonly string[] = ['duplicate', 'notFound', 'alreadyFriends', 'requestHandled', 'notAllowed'];

/** Dịch ToastKey của VM thành toast (success mint / warn coral). */
export function SocialToastView({
  toast,
  onHide,
  action,
  testID,
}: {
  toast: (ToastKey & { nonce: number; tone: 'success' | 'warn' }) | null;
  onHide: () => void;
  action?: { label: string; onPress: () => void };
  testID?: string;
}) {
  const { t } = useTranslation();
  if (!toast) return null;
  const message =
    toast.key === 'error'
      ? toast.error === 'offline'
        ? t('friends.write')
        : t(`friends.error.${TOAST_ERRORS.includes(toast.error) ? toast.error : 'unknown'}`)
      : toast.key === 'accepted' || toast.key === 'nowFriends'
        ? t(`friends.toast.${toast.key}`, { name: toast.name })
        : t(`friends.toast.${toast.key}`);
  return <Toast message={message} tone={toast.tone} nonce={toast.nonce} onHide={onHide} action={action} testID={testID} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { paddingLeft: 16, paddingRight: 12, paddingVertical: 8, minHeight: 60, justifyContent: 'center', gap: 8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1 },
  card: { borderRadius: 20, paddingVertical: 4, overflow: 'hidden' },
  divider: { borderTopWidth: 1 },
});
