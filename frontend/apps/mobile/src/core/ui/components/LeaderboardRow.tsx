import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';
import { PelaIcon } from '../icons';
import { avatarToneFor } from '../logic/avatarTone';
import { formatNumber } from '../logic/display';
import type { CefrLevel } from '../../../domain/types';
import { Avatar } from './Avatar';
import { TierChip } from './TierChip';

export interface LeaderboardPerson {
  rank: number;
  name: string;
  avatarUrl: string | null;
  stars: number;
  isMe?: boolean;
  /** Kỳ của số sao: `weekly` thì nhãn cho trình đọc màn hình ghi "sao tuần này". */
  period?: 'weekly' | 'all_time';
  /** Bậc học hiện tại (thay cho huy hiệu nổi bật, GAP-95); null/bỏ trống = không hiện chip. */
  level?: CefrLevel | null;
  onPress?: () => void;
  testID?: string;
}

/** Điểm xếp hạng = sao (Figma 481:5910). */
export function LeaderboardStars({ value, small = false }: { value: number; small?: boolean }) {
  const theme = useTheme();
  const { i18n } = useTranslation();
  return (
    <View style={styles.points}>
      <PelaIcon name="Star" size={16} />
      <Text style={[small ? theme.typeScale.captionBold : theme.typeScale.bodyStrong, { color: theme.colors.starFg }]}>
        {formatNumber(value, i18n.language)}
      </Text>
    </View>
  );
}

/** Dòng bảng xếp hạng (LeaderboardRow 481:5910): bo 20, đệm 10/14; dòng của mình nền blue-50 viền blue-300. */
export function LeaderboardRow({ rank, name, avatarUrl, stars, isMe = false, period, level, onPress, testID }: LeaderboardPerson) {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={[t(period === 'weekly' ? 'ui.leaderboard.rowWeekly' : 'ui.leaderboard.row', { rank, name, stars }), isMe ? t('ui.leaderboard.you') : null, level ? t('home.tierA11y', { tier: t(`cefr.tier.${level}`) }) : null].filter(Boolean).join(', ')}
      style={[
        styles.row,
        isMe
          ? { backgroundColor: theme.colors.bgPrimarySubtle, borderColor: theme.colors.borderAccent }
          : { backgroundColor: theme.colors.bgSurface, borderColor: theme.colors.bgSurface },
      ]}
    >
      <Text style={[theme.typeScale.statValue, styles.rank, { color: theme.colors.textTertiary }]}>{rank}</Text>
      <Avatar name={name} size={44} tone={avatarToneFor(name)} source={avatarUrl ? { uri: avatarUrl } : undefined} />
      <View style={styles.info}>
        <Text style={[theme.typeScale.bodyStrong, { color: theme.colors.textPrimary }]}>
          {name}
          {isMe ? <Text style={{ color: theme.colors.textBrand }}>{` ${t('ui.leaderboard.you')}`}</Text> : null}
        </Text>
        {level ? <TierChip level={level} /> : null}
      </View>
      <LeaderboardStars value={stars} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 2 },
  rank: { minWidth: 30, textAlign: 'center' },
  info: { flex: 1, gap: 2 },
  points: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
