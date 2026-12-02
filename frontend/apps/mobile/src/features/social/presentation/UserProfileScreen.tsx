import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AchievementBadge,
  Avatar,
  BottomSheet,
  Button,
  ConfirmDialog,
  IconButton,
  InlineAlert,
  Mascot,
  RankBadge,
  Screen,
  Toast,
  type RankTier,
} from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { CEFR_TIER } from '../../../core/ui/logic/cefrTier';
import type { RootStackParamList } from '../../../app/navigation/types';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { relationAction } from '../application/socialRules';
import { avatarToneFor } from '../../../core/ui/logic/avatarTone';
import { SocialToastView } from './SocialParts';
import { useUserProfileViewModel } from './useSocialViewModels';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * 29 Hồ sơ người khác (Figma 659:19751; UC-05, Profile.View.Public, BR-31). Chỉ tên, avatar, bậc, streak, huy hiệu
 * ghim (Figma còn ô Sao và Bạn bè: bỏ theo SRS, GAP-76). Người đã chặn nhau hiện như không tồn tại. Nút chính theo
 * quan hệ; ⋮: Hủy kết bạn, Báo cáo, Chặn.
 */
export function UserProfileScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const nav = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootStackParamList, 'UserProfile'>>();
  const { userId, reported } = route.params;
  const vm = useUserProfileViewModel(userId);
  const [menu, setMenu] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [reportToast, setReportToast] = useState<number | null>(null);

  // Vừa gửi báo cáo xong (màn 30 quay lại): toast kèm "Chặn người này"; tham số được xoá khi toast ẩn.
  const [seenReported, setSeenReported] = useState(false);
  if (reported && !seenReported) {
    setSeenReported(true);
    setReportToast((n) => (n ?? 0) + 1);
  } else if (!reported && seenReported) {
    setSeenReported(false);
  }

  const topBar = (showMenu: boolean) => (
    <View style={[styles.topBar, { paddingTop: insets.top + 4 }]}>
      <IconButton
        variant="ghost"
        accessibilityLabel={t('common.back')}
        renderIcon={(c, s) => <UIIcon name="ArrowLeft" size={s} color={c} />}
        onPress={() => nav.goBack()}
        testID="user-profile-back"
      />
      {showMenu ? (
        <IconButton
          variant="ghost"
          accessibilityLabel={t('userProfile.menuTitle')}
          renderIcon={(c, s) => <UIIcon name="MenuDots" size={s} color={c} />}
          onPress={() => setMenu(true)}
          testID="user-profile-menu"
        />
      ) : null}
    </View>
  );

  const stateView = (title: string, body: string, retry?: boolean) => (
    <View style={styles.flex}>
      {topBar(false)}
      <Screen edges={['bottom']}>
        <View style={styles.center}>
          <Mascot pose="comfort" width={100} />
          <Text style={[theme.typeScale.h3, styles.centerText, { color: theme.colors.textPrimary }]} accessibilityRole="header">
            {title}
          </Text>
          <Text style={[theme.typeScale.body, styles.centerText, { color: theme.colors.textSecondary }]}>{body}</Text>
          {retry ? <Button label={t('common.retry')} variant="secondary" onPress={() => void vm.retry()} testID="user-profile-retry" /> : null}
        </View>
      </Screen>
    </View>
  );

  if (vm.blocked && vm.profile) {
    return stateView(t('userProfile.toastBlocked', { name: vm.profile.fullName }), t('userProfile.notFoundBody'));
  }
  if (vm.status === 'notFound') return stateView(t('userProfile.notFoundTitle'), t('userProfile.notFoundBody'));
  if (vm.status === 'loading') {
    return (
      <View style={styles.flex}>
        {topBar(false)}
        <Screen edges={['bottom']}>
          <LearningStateView kind="loading" />
        </Screen>
      </View>
    );
  }
  const p = vm.profile;
  if (vm.status !== 'ready' || !p) {
    return (
      <View style={styles.flex}>
        {topBar(false)}
        <Screen edges={['bottom']}>
          <LearningStateView kind={vm.status === 'offline' ? 'offline' : 'unknown'} onRetry={() => void vm.retry()} />
        </Screen>
      </View>
    );
  }

  const tierName = t(`cefr.tier.${p.cefrLevel}`);
  const action = relationAction(p.relation);
  const primary =
    action === 'add' ? (
      <Button
        label={t('userProfile.add')}
        size="lg"
        fullWidth
        disabled={!vm.canWrite}
        renderLeftIcon={() => <PelaIcon name="AddFriend" size={24} />}
        onPress={vm.add}
        testID="user-profile-add"
      />
    ) : action === 'accept' ? (
      <Button label={t('userProfile.accept')} size="lg" fullWidth disabled={!vm.canWrite} onPress={vm.accept} testID="user-profile-accept" />
    ) : action === 'cancel' ? (
      <>
        <InlineAlert tone="info" message={t('userProfile.sentNotice')} testID="user-profile-sent" />
        <Button label={t('userProfile.cancel')} variant="secondary" size="lg" fullWidth disabled={!vm.canWrite} onPress={vm.cancel} testID="user-profile-cancel" />
      </>
    ) : (
      <View style={[styles.friendsChip, { backgroundColor: theme.colors.successBg }]} accessible accessibilityLabel={t('userProfile.friends')} testID="user-profile-friends">
        <UIIcon name="Check" size={18} color={theme.colors.successFg} />
        <Text style={[theme.typeScale.buttonMd, { color: theme.colors.successFg }]}>{t('userProfile.friends')}</Text>
      </View>
    );

  return (
    <View style={styles.flex}>
      {topBar(true)}
      <Screen edges={['bottom']} contentStyle={styles.content}>
        {!vm.online ? <InlineAlert tone="info" message={t('userProfile.write')} testID="user-profile-offline" /> : null}
        <View style={styles.head}>
          <Avatar name={p.fullName} tone={avatarToneFor(p.fullName)} size={96} source={p.avatarUrl ? { uri: p.avatarUrl } : undefined} />
          <Text style={[theme.typeScale.h1, styles.centerText, { color: theme.colors.textPrimary, marginTop: 6 }]}>{p.fullName}</Text>
          {p.username ? <Text style={[theme.typeScale.caption, styles.centerText, { color: theme.colors.textSecondary }]}>@{p.username}</Text> : null}
          <View style={styles.rank} accessible accessibilityLabel={t('home.tierA11y', { tier: tierName })}>
            <RankBadge tier={CEFR_TIER[p.cefrLevel] as RankTier} width={24} />
            <Text style={[theme.typeScale.buttonSm, { color: theme.colors.textBrand }]}>{tierName}</Text>
          </View>
        </View>

        <View style={[styles.streak, { backgroundColor: theme.colors.streakBg, borderRadius: theme.radii.answer }]} accessible accessibilityLabel={t('home.streakA11y', { count: p.currentStreak })}>
          <PelaIcon name="Streak" size={24} />
          <Text style={[theme.typeScale.h3, { color: theme.colors.streakFg }]}>{p.currentStreak}</Text>
          <Text style={[theme.typeScale.captionBold, { color: theme.colors.streakFg }]}>{t('userProfile.streak')}</Text>
        </View>

        {primary}

        <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
          <Text style={[theme.typeScale.captionBold, { color: theme.colors.textTertiary }]} accessibilityRole="header">
            {t('userProfile.badges').toLocaleUpperCase()}
          </Text>
          {p.displayedBadges.length > 0 ? (
            <View style={[styles.featured, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
              {p.displayedBadges.map((b) => (
                <View key={b.badgeId} style={styles.featuredItem} accessible accessibilityLabel={b.description}>
                  <AchievementBadge category={b.category} tier={b.tier} width={56} />
                  <Text style={[theme.typeScale.badge, styles.centerText, { color: theme.colors.textPrimary }]}>{b.description}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={[theme.typeScale.body, { color: theme.colors.textSecondary }]}>{t('userProfile.noBadges')}</Text>
          )}
        </View>
      </Screen>

      <BottomSheet visible={menu} onClose={() => setMenu(false)}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 8 }]}>
          <Text style={[theme.typeScale.h3, { color: theme.colors.textPrimary }]} accessibilityRole="header">
            {p.fullName}
          </Text>
          {p.relation === 'friend' ? (
            <Button
              label={t('userProfile.removeFriend')}
              variant="soft"
              fullWidth
              disabled={!vm.canWrite}
              onPress={() => {
                setMenu(false);
                setConfirmRemove(true);
              }}
              testID="user-profile-menu-remove"
            />
          ) : null}
          <Button
            label={t('userProfile.report')}
            variant="soft"
            fullWidth
            onPress={() => {
              setMenu(false);
              nav.navigate('ReportUser', { userId: p.userId, name: p.fullName });
            }}
            testID="user-profile-menu-report"
          />
          <Button
            label={t('userProfile.block')}
            variant="danger"
            fullWidth
            disabled={!vm.canWrite}
            onPress={() => {
              setMenu(false);
              setConfirmBlock(true);
            }}
            testID="user-profile-menu-block"
          />
        </View>
      </BottomSheet>

      <ConfirmDialog
        visible={confirmBlock}
        title={t('userProfile.blockTitle', { name: p.fullName })}
        message={t('userProfile.blockMessage', { name: p.fullName })}
        cancelLabel={t('common.cancel')}
        confirmLabel={t('userProfile.blockConfirm')}
        destructive
        renderIcon={(c, s) => <UIIcon name="Exclamation" size={s} color={c} />}
        onCancel={() => setConfirmBlock(false)}
        onConfirm={() => {
          setConfirmBlock(false);
          void vm.block();
        }}
        testID="user-profile-block-dialog"
      />
      <ConfirmDialog
        visible={confirmRemove}
        title={t('friends.remove.title', { name: p.fullName })}
        message={t('friends.remove.message', { name: p.fullName })}
        cancelLabel={t('friends.remove.keep')}
        confirmLabel={t('friends.remove.confirm')}
        destructive
        renderIcon={(c, s) => <UIIcon name="Logout" size={s} color={c} />}
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => {
          setConfirmRemove(false);
          vm.removeFriend();
        }}
        testID="user-profile-remove-dialog"
      />
      <SocialToastView toast={vm.toast} onHide={vm.clearToast} testID="user-profile-toast" />
      {reportToast !== null && !vm.toast ? (
        <Toast
          message={t('report.sent')}
          nonce={reportToast}
          onHide={() => {
            setReportToast(null);
            nav.setParams({ reported: false });
          }}
          action={{ label: t('report.blockAction'), onPress: () => setConfirmBlock(true) }}
          testID="user-profile-report-toast"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12 },
  content: { gap: 14, paddingTop: 0 },
  center: { alignItems: 'center', gap: 12, paddingVertical: 40 },
  centerText: { textAlign: 'center' },
  head: { alignItems: 'center', gap: 4 },
  rank: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, minHeight: 32 },
  streak: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 64, paddingHorizontal: 16 },
  friendsChip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 56, borderRadius: 9999 },
  card: { borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  featured: { flexDirection: 'row', justifyContent: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 24 },
  featuredItem: { flex: 1, maxWidth: 92, alignItems: 'center', gap: 4 },
  sheet: { gap: 12 },
});
