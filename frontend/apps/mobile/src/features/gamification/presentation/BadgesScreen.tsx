import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AchievementBadge, InlineAlert, Screen, Toast } from '../../../core/ui/components';
import { UIIcon } from '../../../core/ui/icons';
import { useTheme } from '../../../core/ui/theme';
import { LearningStateView } from '../../roadmap/presentation/LearningStates';
import { MAX_DISPLAYED_BADGES } from '../application/gamificationUseCases';
import type { Badge } from '../application/types';
import { useBadgesViewModel } from './useBadgesViewModel';

/**
 * 32 Huy hiệu (Figma 667:24577, UC-13, BR-22): 7 nhóm × 4 cấp; chưa đạt thì xám + tiến độ. Chỉ ghim huy hiệu
 * đã đạt, tối đa 3 (cảnh báo 667:26898); lưu ngay, toast 667:27469; lỗi thì hoàn tác.
 */
export function BadgesScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const vm = useBadgesViewModel();
  // Chữ lớn: "Đã đạt n/4" xuống dòng dưới tên nhóm (canh baseline cắt dòng thứ hai).
  const stacked = useWindowDimensions().fontScale >= 1.3;

  const toast = vm.toast ? (
    <Toast
      message={t(`badges.toast.${vm.toast.value.kind}`)}
      tone={vm.toast.value.kind === 'saved' ? 'success' : 'warn'}
      nonce={vm.toast.nonce}
      onHide={vm.clearToast}
      testID="badges-toast"
    />
  ) : null;

  if (vm.status !== 'ready' || !vm.active) {
    return (
      <Screen edges={['bottom']}>
        <LearningStateView
          kind={vm.status === 'ready' ? 'loading' : vm.status}
          onRetry={() => void vm.retry()}
          offlineBody={t('badges.offlineBody')}
        />
      </Screen>
    );
  }
  const g = vm.active;

  return (
    <View style={styles.flex}>
      <Screen edges={['bottom']} contentStyle={styles.content}>
        {!vm.online ? <InlineAlert tone="info" message={t('badges.offline')} testID="badges-offline" /> : null}

        {/* Đang ghim */}
        <View style={[styles.card, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
          <View style={styles.rowHead}>
            <Text style={[theme.typeScale.captionBold, { color: theme.colors.textTertiary }]} accessibilityRole="header">
              {t('badges.pinned').toLocaleUpperCase()}
            </Text>
            <View style={styles.flex} />
            <Text style={[theme.typeScale.captionBold, { color: theme.colors.textLink }]}>
              {t('badges.pinnedCount', { n: vm.pinned.length, max: MAX_DISPLAYED_BADGES })}
            </Text>
            {vm.pinned.length > 0 ? (
              <Pressable
                onPress={vm.unpinAll}
                disabled={!vm.canPin}
                accessibilityRole="button"
                accessibilityState={{ disabled: !vm.canPin }}
                hitSlop={8}
                style={[styles.unpinAll, { backgroundColor: theme.colors.bgSurfaceAlt, opacity: vm.canPin ? 1 : 0.5 }]}
                testID="badges-unpin-all"
              >
                <UIIcon name="Unpin" size={14} color={theme.colors.textSecondary} />
                <Text style={[theme.typeScale.captionBold, { color: theme.colors.textSecondary }]}>{t('badges.unpinAll')}</Text>
              </Pressable>
            ) : null}
          </View>
          <View style={[styles.featured, theme.elevation.sm, { backgroundColor: theme.colors.bgSurface }]}>
            {vm.pinned.length === 0 ? (
              <Text style={[theme.typeScale.caption, styles.center, { color: theme.colors.textTertiary }]}>{t('badges.noPinned')}</Text>
            ) : (
              vm.pinned.map((b) => (
                <View key={b.badgeId} style={styles.featuredItem} accessible accessibilityLabel={b.description}>
                  <AchievementBadge category={b.category} tier={b.tier} width={56} />
                  <Text style={[theme.typeScale.badge, styles.center, { color: theme.colors.textPrimary }]}>{b.description}</Text>
                </View>
              ))
            )}
          </View>
        </View>

        {/* Chip nhóm (cuộn ngang) */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} accessibilityRole="tablist">
          {vm.groups.map((x) => {
            const on = x.category === g.category;
            return (
              <Pressable
                key={x.category}
                onPress={() => vm.selectCategory(x.category)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[
                  styles.chip,
                  on
                    ? { backgroundColor: theme.colors.bgPrimarySubtle, borderColor: theme.colors.borderAccent }
                    : [{ backgroundColor: theme.colors.bgSurface, borderColor: 'transparent' }, theme.elevation.xs],
                ]}
                testID={`badges-chip-${x.category}`}
              >
                <AchievementBadge category={x.category} tier={1} width={18} locked={x.earnedCount === 0} />
                <Text style={[theme.typeScale.tab, { color: on ? theme.colors.textBrand : theme.colors.textPrimary }]}>
                  {t(`badges.group.${x.category}`)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={stacked ? styles.groupHeadStacked : styles.groupHead}>
          <Text style={[theme.typeScale.h2, { color: theme.colors.textPrimary }]} accessibilityRole="header">
            {t(`badges.group.${g.category}`)}
          </Text>
          <Text style={[theme.typeScale.caption, styles.noShrink, { color: theme.colors.textTertiary }]}>
            {t('badges.earned', { n: g.earnedCount, total: g.badges.length })}
          </Text>
        </View>

        <View style={styles.grid}>
          {g.badges.map((b) => (
            <BadgePinTile key={b.badgeId} badge={b} disabled={!vm.canPin} onPress={() => vm.toggle(b.badgeId)} />
          ))}
        </View>
      </Screen>
      {toast}
    </View>
  );
}

function BadgePinTile({ badge, disabled, onPress }: { badge: Badge; disabled: boolean; onPress: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const locked = badge.earnedAt === null;
  const pinned = badge.isDisplayed;
  const tier = t('badges.tier', { n: badge.tier });
  const label = locked
    ? t('badges.a11y.locked', { tier, goal: badge.description, progress: badge.progress, threshold: badge.threshold })
    : t(pinned ? 'badges.a11y.unpin' : 'badges.a11y.pin', { tier, goal: badge.description });
  const pin = pinned
    ? { bg: theme.colors.bgPrimary, fg: theme.colors.textOnPrimary }
    : { bg: theme.colors.bgSurfaceAlt, fg: theme.colors.textDisabled };
  return (
    <Pressable
      onPress={onPress}
      disabled={locked || disabled}
      accessibilityRole={locked ? 'text' : 'button'}
      accessibilityLabel={label}
      accessibilityState={locked ? undefined : { selected: pinned, disabled }}
      style={({ pressed }) => [
        styles.tile,
        pinned
          ? { backgroundColor: theme.colors.bgPrimarySubtle, borderColor: theme.colors.borderAccent }
          : [{ backgroundColor: theme.colors.bgSurface, borderColor: 'transparent' }, theme.elevation.xs],
        pressed ? { transform: [{ scale: 0.97 }] } : null,
      ]}
      testID={`badge-${badge.category}-${badge.tier}`}
    >
      <AchievementBadge category={badge.category} tier={badge.tier} width={72} locked={locked} />
      <Text style={[theme.typeScale.h3, styles.center, { color: theme.colors.textPrimary, marginTop: 4 }]}>{tier}</Text>
      <Text style={[theme.typeScale.caption, styles.center, { color: theme.colors.textSecondary }]}>{badge.description}</Text>
      {locked ? (
        <Text style={[theme.typeScale.captionBold, styles.center, { color: theme.colors.textTertiary }]}>
          {t('badges.progress', { progress: badge.progress, threshold: badge.threshold })}
        </Text>
      ) : null}
      <View style={[styles.pinBtn, { backgroundColor: pin.bg }]}>
        <UIIcon name={locked ? 'Lock' : 'Pin'} size={16} color={pin.fg} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  noShrink: { flexShrink: 0 },
  content: { gap: 14 },
  card: { borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12, gap: 6 },
  rowHead: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 30, flexWrap: 'wrap' },
  unpinAll: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, minHeight: 30, borderRadius: 9999 },
  featured: { flexDirection: 'row', justifyContent: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 24, minHeight: 102, alignItems: 'center' },
  featuredItem: { flex: 1, maxWidth: 92, alignItems: 'center', gap: 4 },
  chips: { gap: 8, paddingVertical: 2, paddingHorizontal: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 44, borderRadius: 9999, borderWidth: 2 },
  groupHeadStacked: { gap: 2 },
  groupHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  tile: { width: '48.3%', alignItems: 'center', gap: 4, paddingTop: 16, paddingBottom: 14, paddingHorizontal: 12, borderRadius: 20, borderWidth: 2 },
  pinBtn: { position: 'absolute', top: 8, right: 8, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
