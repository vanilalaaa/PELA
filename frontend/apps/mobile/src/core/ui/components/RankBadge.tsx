import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { grayscaleSvg } from '../logic/svgGray';
import { UIIcon } from '../icons';
import { useTheme } from '../theme';
import { rankMedal1, rankMedal2, rankMedal3, rankMedal4, rankMedal5, rankMedal6 } from '../brand/brandSvgs';

export type RankTier = 1 | 2 | 3 | 4 | 5 | 6;

const MEDALS = { 1: rankMedal1, 2: rankMedal2, 3: rankMedal3, 4: rankMedal4, 5: rankMedal5, 6: rankMedal6 } as const;

export interface RankBadgeProps {
  /** Cấp 1–6 (Đồng → Tinh Anh), ứng A1–C2. */
  tier: RankTier;
  /** Chiều rộng; chiều cao theo tỉ lệ gốc 32×35.2. */
  width?: number;
  /** Chưa mở: art xám + mờ 40% + khoá trên nền tròn trắng (RankBadge Locked=true). */
  locked?: boolean;
  testID?: string;
}

/** Huy chương cấp bậc (Figma RankBadge 467:3978, bản không nhãn). Trang trí, ẩn với trình đọc màn hình. */
export function RankBadge({ tier, width, locked = false, testID }: RankBadgeProps) {
  const theme = useTheme();
  const art = MEDALS[tier];
  const w = width ?? art.width;
  const h = (w * art.height) / art.width;
  const xml = useMemo(() => (locked ? grayscaleSvg(art.xml) : art.xml), [art.xml, locked]);
  // Khoá giữa huy chương: inset 28.18% / 33% / 40.91% (RankBadge Locked 467:3685).
  const lock = 0.34 * w;
  return (
    <View testID={testID} style={{ width: w, height: h }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={locked ? styles.faded : null}>
        <SvgXml xml={xml} width={w} height={h} />
      </View>
      {locked ? (
        <View
          style={[
            styles.lock,
            theme.elevation.xs,
            { width: lock, height: lock, borderRadius: lock * 0.25, left: 0.33 * w, top: 0.2818 * h, backgroundColor: theme.colors.bgSurface },
          ]}
        >
          <UIIcon name="Lock" size={lock * 0.53} color={theme.colors.textTertiary} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  faded: { opacity: 0.4 },
  lock: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
});
