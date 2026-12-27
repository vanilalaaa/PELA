import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { CefrLevel } from '../../../domain/types';
import { CEFR_TIER } from '../logic/cefrTier';
import { useTheme } from '../theme';
import { RankBadge, type RankTier } from './RankBadge';

/**
 * Chip bậc học hiện tại, nhỏ và màu chữ phụ: huy chương bậc + tên bậc, cùng cách gọi với Hồ sơ (`cefr.tier.*`).
 * Dòng Xếp hạng: tên bậc dài xuống tối đa 2 dòng. Bục top 3 (`center`): một dòng, tự thu nhỏ chữ khi cột hẹp để huy hiệu luôn sát chữ.
 */
export function TierChip({ level, center = false, testID }: { level: CefrLevel; center?: boolean; testID?: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View style={[styles.chip, center ? styles.center : null]} testID={testID} accessible={false}>
      <RankBadge tier={CEFR_TIER[level] as RankTier} width={16} />
      <Text
        style={[center ? theme.typeScale.micro : theme.typeScale.caption, center ? styles.centerText : styles.fill, styles.name, { color: theme.colors.textSecondary }]}
        numberOfLines={center ? 1 : 2}
        adjustsFontSizeToFit={center}
        minimumFontScale={0.7}
      >
        {t(`cefr.tier.${level}`)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'stretch' },
  center: { justifyContent: 'center', alignSelf: 'center', maxWidth: '100%' },
  name: { flexShrink: 1 },
  // Dòng thường: chữ lấy hết phần rộng còn lại, tránh Android đo chữ quá hẹp rồi ngắt "Tập / sự".
  fill: { flex: 1 },
  centerText: { textAlign: 'center' },
});
