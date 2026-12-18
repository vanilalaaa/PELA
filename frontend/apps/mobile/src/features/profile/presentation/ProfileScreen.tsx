import React, { useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AchievementBadge, Avatar, Button, ConfirmDialog, IconButton, Mascot, RankBadge, Screen } from '../../../core/ui/components';
import type { RankTier } from '../../../core/ui/components';
import { PelaIcon, UIIcon } from '../../../core/ui/icons';
import { formatNumber } from '../../../core/ui/logic/display';
import { useTheme } from '../../../core/ui/theme';
import type { RootStackParamList } from '../../../app/navigation/types';
import { LearningStateView, StaleNotice } from '../../roadmap/presentation/LearningStates';
import type { DisplayedBadge } from '../application/types';
import { useProfileViewModel } from './useProfileViewModels';

type Nav = NativeStackNavigationProp<RootStackParamList>;

/**
 * 28 Hồ sơ của mình (Figma 659:18734, UC-04 Profile.View.Own, FLOW-16). Theo duyệt đợt 1: nút "Sửa hồ sơ" dưới
 * pill cấp bậc, ô "Từ đã học" thay ô Bạn bè (AS-14), thẻ "Báo cáo tiến độ" (FLOW-19) trước Huy hiệu cấp bậc.
 */
export function ProfileScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const nav = useNavigation<Nav>();
  const vm = useProfileViewModel();
  // Chữ lớn: thang cấp bậc 2 cột để tên bậc không bị cắt giữa từ.
  const twoCols = useWindowDimensions().fontScale >= 1.3;
  const [refreshing, setRefreshing] = useState(false);
  const p = vm.profile;
  const requests = p?.pendingRequestCount ?? 0;

  const header = (
    <View style={styles.header}>
      <Text style={[theme.typeScale.h1, styles.flex, { color: theme.colors.textPrimary }]} accessibilityRole="header" numberOfLines={1}>
        {t('profile.title')}
      </Text>
      <View>
        <IconButton
          variant="soft"
          accessibilityLabel={requests > 0 ? t('profile.friendsWithRequests', { count: requests }) : t('profile.friends')}
          renderIcon={(_, size) => <PelaIcon name="Friends" size={size} />}
          onPress={() => nav.navigate('Friends', requests > 0 ? { tab: 'requests' } : undefined)}
          testID="profile-friends"
        />
        {requests > 0 ? (
          <View
            style={[styles.dot, { backgroundColor: theme.colors.warnFg, borderColor: theme.colors.bgCanvas }]}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            <Text allowFontScaling={false} style={[theme.typeScale.micro, { color: theme.colors.textOnPrimary }]}>
              {requests > 9 ? '9+' : requests}
            </Text>
          </View>
        ) : null}
      </View>
      <IconButton
        variant="soft"
        accessibilityLabel={t('profile.settings')}
        renderIcon={(_, size) => <PelaIcon name="Settings" size={size} />}
        onPress={() => nav.navigate('Settings')}
        testID="profile-settings"
      />
    </View>
  );

  if (!p) {
    return (
      <Screen header={header}>
        <LearningStateView
          kind={vm.status === 'ready' ? 'loading' : vm.status}
          onRetry={() => void vm.retry()}
          offlineBody={t('profile.offlineBody')}
        />
      </Screen>
    );
  }

  const tierName = t(`cefr.tier.${p.cefrLevel}`);
  const card = [styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }];

  return (
    <Screen
      header={header}
      contentStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          // Vòng xoay nằm phía trên nội dung, không đè lên avatar; luôn tắt dù làm mới lỗi.
          progressViewOffset={0}
          onRefresh={async () => {
            setRefreshing(true);
            try {
              await vm.retry();
            } finally {
              setRefreshing(false);
            }
          }}
        />
      }
    >
      {vm.stale ? <StaleNotice online={vm.online} onRetry={() => void vm.retry()} /> : null}

      {/* ProfileHeader 579:11976 */}
      <View style={styles.profileHead}>
        <Avatar name={p.fullName} tone="lilac" size={96} source={p.avatarUrl ? { uri: p.avatarUrl } : undefined} />
        <Text style={[theme.typeScale.h1, styles.center, { color: theme.colors.textPrimary, marginTop: 6 }]}>{p.fullName}</Text>
        {p.username ? (
          <Text style={[theme.typeScale.caption, styles.center, { color: theme.colors.textSecondary }]}>@{p.username}</Text>
        ) : null}
        <View style={styles.rankPill} accessible accessibilityLabel={t('home.tierA11y', { tier: tierName })}>
          <RankBadge tier={vm.tier as RankTier} width={24} />
          <Text style={[theme.typeScale.buttonSm, { color: theme.colors.textBrand }]} numberOfLines={1}>{tierName}</Text>
        </View>
        <View style={styles.editBtn}>
          <Button
            label={t('profile.edit')}
            size="sm"
            variant="secondary"
            renderLeftIcon={(c, s) => <UIIcon name="Pen" size={s} color={c} />}
            onPress={() => nav.navigate('EditProfile')}
            testID="profile-edit"
          />
        </View>
      </View>

      {/* StatTileRow 579:12099: Sao · Streak · Từ đã học */}
      <View style={styles.stats}>
        <StatTile icon={<PelaIcon name="Star" size={24} />} value={p.starTotal} label={t('profile.stat.stars')} bg={theme.colors.starBg} fg={theme.colors.starFg} />
        <StatTile
          icon={<PelaIcon name="Streak" size={24} />}
          value={p.currentStreak}
          label={t('profile.stat.streak')}
          bg={theme.colors.streakBg}
          fg={theme.colors.streakFg}
        />
        <StatTile
          icon={<PelaIcon name="Flashcards" size={24} />}
          value={p.wordsLearned}
          label={t('profile.stat.words')}
          bg={theme.colors.infoBg}
          fg={theme.colors.infoFg}
        />
      </View>

      {/* Huy hiệu nổi bật (FeaturedBadges 504:9524) */}
      <View style={card}>
        <View style={styles.rowHead}>
          <Text style={[theme.typeScale.captionBold, styles.flex, { color: theme.colors.textTertiary }]} accessibilityRole="header">
            {t('profile.featured.title').toLocaleUpperCase()}
          </Text>
          <Pressable
            onPress={() => nav.navigate('Badges')}
            accessibilityRole="button"
            hitSlop={8}
            style={styles.link}
            testID="profile-badges"
          >
            <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.bgPrimaryPress }]}>{t('profile.featured.seeAll')}</Text>
          </Pressable>
        </View>
        {p.displayedBadges.length > 0 ? (
          <View style={[styles.featured, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
            {p.displayedBadges.map((b) => (
              <FeaturedBadge key={b.badgeId} badge={b} />
            ))}
          </View>
        ) : (
          <View style={[styles.emptyPins, { borderColor: theme.colors.borderAccent }]}>
            <Text style={[theme.typeScale.body, styles.center, { color: theme.colors.textSecondary }]}>{t('profile.featured.empty')}</Text>
            <Button
              label={t('profile.featured.pin')}
              size="sm"
              variant="soft"
              renderLeftIcon={(c, s) => <UIIcon name="Pin" size={s} color={c} />}
              onPress={() => nav.navigate('Badges')}
              testID="profile-pin"
            />
          </View>
        )}
      </View>

      {/* Báo cáo tiến độ (FLOW-19, màn tạm) */}
      <Pressable
        onPress={() => nav.navigate('ProgressReport')}
        accessibilityRole="button"
        accessibilityLabel={`${t('profile.report.title')}. ${t('profile.report.body')}`}
        style={({ pressed }) => [...card, styles.report, pressed ? { opacity: 0.85 } : null]}
        testID="profile-report"
      >
        <PelaIcon name="Checklist" size={32} />
        <View style={styles.flex}>
          <Text style={[theme.typeScale.h3, { color: theme.colors.textPrimary }]}>{t('profile.report.title')}</Text>
          <Text style={[theme.typeScale.caption, { color: theme.colors.textSecondary }]}>{t('profile.report.body')}</Text>
        </View>
        <UIIcon name="CaretRight" size={20} color={theme.colors.iconDefault} />
      </Pressable>

      {/* RankLadder 582:12303 */}
      <View style={[styles.card, theme.elevation.xs, { backgroundColor: theme.colors.bgSurface, gap: 12, padding: 16 }]}>
        <View style={styles.rowHead}>
          <Text style={[theme.typeScale.eyebrow, styles.flex, { color: theme.colors.textSecondary }]} accessibilityRole="header">
            {t('profile.ladder.title').toLocaleUpperCase()}
          </Text>
          <Text style={[theme.typeScale.captionBold, { color: theme.colors.textLink }]}>{t('profile.ladder.step', { n: vm.tier })}</Text>
        </View>
        <View style={styles.ladder}>
          {vm.ladder.map((r) => {
            const name = t(`cefr.tier.${r.level}`);
            const current = r.state === 'current';
            const locked = r.state === 'locked';
            return (
              <View
                key={r.level}
                accessible
                accessibilityLabel={t(`profile.ladder.${r.state}`, { tier: name })}
                style={[
                  styles.ladderItem,
                  twoCols ? styles.ladderItemWide : null,
                  current ? { backgroundColor: theme.colors.bgPrimarySubtle, borderColor: theme.colors.borderAccent, borderWidth: 2 } : null,
                ]}
              >
                <View style={styles.ladderBadge}>
                  <RankBadge tier={r.tier as RankTier} width={48} locked={locked} />
                  {locked ? (
                    <View style={styles.ladderLock}>
                      <UIIcon name="Lock" size={16} color={theme.colors.textDisabled} />
                    </View>
                  ) : null}
                </View>
                <Text
                  style={[
                    theme.typeScale.captionBold,
                    styles.center,
                    styles.stretch,
                    { color: current ? theme.colors.textBrand : locked ? theme.colors.textTertiary : theme.colors.textPrimary },
                  ]}
                >
                  {name}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      <Button
        label={t('profile.logout.action')}
        size="sm"
        variant="secondary"
        fullWidth
        renderLeftIcon={(c, s) => <UIIcon name="Logout" size={s} color={c} />}
        loading={vm.logoutState === 'checking'}
        onPress={vm.requestLogout}
        testID="profile-logout"
      />

      {/* 50 Đăng xuất: outbox trống → câu "đã lưu"; còn bài chưa đồng bộ → cảnh báo mất kết quả (BR-13). */}
      <ConfirmDialog
        visible={vm.logoutState !== null && vm.logoutState !== 'checking'}
        title={t('profile.logout.title')}
        message={
          vm.logoutState && vm.logoutState !== 'checking' && vm.logoutState.kind === 'pending'
            ? vm.logoutState.count
              ? t('profile.logout.pending', { count: vm.logoutState.count })
              : t('profile.logout.pendingUnknown')
            : t('profile.logout.message')
        }
        cancelLabel={vm.logoutState && vm.logoutState !== 'checking' && vm.logoutState.kind === 'pending' ? t('profile.logout.syncFirst') : t('common.cancel')}
        confirmLabel={
          vm.logoutState && vm.logoutState !== 'checking' && vm.logoutState.kind === 'pending' ? t('profile.logout.anyway') : t('profile.logout.action')
        }
        destructive={vm.logoutState !== null && vm.logoutState !== 'checking' && vm.logoutState.kind === 'pending'}
        onCancel={
          vm.logoutState && vm.logoutState !== 'checking' && vm.logoutState.kind === 'pending' ? vm.requestLogout : vm.cancelLogout
        }
        onDismiss={vm.cancelLogout}
        onConfirm={vm.confirmLogout}
        illustration={<Mascot pose={vm.logoutState && vm.logoutState !== 'checking' && vm.logoutState.kind === 'pending' ? 'comfort' : 'wave'} width={72} />}
        testID="profile-logout-dialog"
      />
    </Screen>
  );
}

function StatTile({ icon, value, label, bg, fg }: { icon: React.ReactNode; value: number; label: string; bg: string; fg: string }) {
  const theme = useTheme();
  const { i18n } = useTranslation();
  const shown = formatNumber(value, i18n.language);
  return (
    <View style={[styles.stat, { backgroundColor: bg, borderRadius: theme.radii.answer }]} accessible accessibilityLabel={`${shown} ${label}`}>
      {icon}
      <Text style={[theme.typeScale.h3, styles.center, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit>
        {shown}
      </Text>
      <Text style={[theme.typeScale.captionBold, styles.center, { color: fg }]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

function FeaturedBadge({ badge }: { badge: DisplayedBadge }) {
  const theme = useTheme();
  return (
    <View style={styles.featuredItem} accessible accessibilityLabel={badge.description}>
      <AchievementBadge category={badge.category} tier={badge.tier} width={56} />
      <Text style={[theme.typeScale.badge, styles.center, { color: theme.colors.textPrimary }]}>{badge.description}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  stretch: { alignSelf: 'stretch' },
  header: { flexDirection: 'row', alignItems: 'center', paddingVertical: 4, minHeight: 52 },
  dot: {
    position: 'absolute',
    left: 24,
    top: 0,
    minWidth: 20,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { gap: 14 },
  profileHead: { alignItems: 'center', gap: 4 },
  // Chip trần (GAP-75): huy chương + tên bậc, không nền.
  rankPill: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, minHeight: 32 },
  editBtn: { marginTop: 8 },
  stats: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, minWidth: 0, minHeight: 88, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 10, paddingHorizontal: 4 },
  card: { borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12, gap: 6 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 30 },
  link: { minHeight: 44, justifyContent: 'center' },
  featured: { flexDirection: 'row', justifyContent: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 24 },
  featuredItem: { flex: 1, maxWidth: 92, alignItems: 'center', gap: 4 },
  emptyPins: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 24, padding: 16, gap: 12, alignItems: 'center' },
  report: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, minHeight: 72 },
  ladder: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  ladderItem: { width: '31.5%', alignItems: 'center', gap: 6, paddingHorizontal: 6, paddingVertical: 10, borderRadius: 16 },
  ladderItemWide: { width: '48.5%' },
  ladderBadge: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  ladderLock: { position: 'absolute', left: 40, top: 0 },
});
