import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { ACHIEVEMENT_ART } from '../brand/achievementSvgs';
import { UIIcon } from '../icons';
import { useTheme } from '../theme';

/** Khung chuẩn của huy hiệu (Figma AchievementBadge 496:9441): 112×116. */
const BASE_W = 112;
const BASE_H = 116;
/** Tier 4 tràn khung (cánh + vương miện): art 121.3×121.3 đặt lệch -4.15% / -0.56%. */
const OVERFLOW = { left: -0.0415, top: -0.0056 };

export interface AchievementBadgeProps {
  /** Nhóm huy hiệu: first_steps, streak, vocabulary, topic, writing, listening, social. */
  category: string;
  /** Cấp 1–4. */
  tier: number;
  /** Chưa đạt: art xám 40% + khoá trên vòng tròn trắng. */
  locked?: boolean;
  /** Chiều rộng; chiều cao theo tỉ lệ 112×116. Mặc định 64. */
  width?: number;
  testID?: string;
}

/** Huy hiệu thành tích (UC-13). Trang trí, ẩn với trình đọc màn hình: nhãn đặt ở phần tử cha. */
export function AchievementBadge({ category, tier, locked = false, width = 64, testID }: AchievementBadgeProps) {
  const theme = useTheme();
  const art = ACHIEVEMENT_ART[`${category}-${tier}`];
  const k = width / BASE_W;
  const height = BASE_H * k;
  const lock = 0.357 * width;
  return (
    <View
      testID={testID}
      style={{ width, height }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {art ? (
        <SvgXml
          xml={locked ? art.lockedXml : art.xml}
          width={art.width * k}
          height={art.height * k}
          style={art.width > BASE_W ? { position: 'absolute', left: OVERFLOW.left * width, top: OVERFLOW.top * height } : null}
        />
      ) : null}
      {locked ? (
        <View
          style={[
            styles.lock,
            theme.elevation.sm,
            {
              width: lock,
              height: lock,
              top: 0.3448 * height,
              left: (width - lock) / 2,
              borderRadius: lock * 0.5,
              backgroundColor: theme.colors.bgSurface,
            },
          ]}
        >
          <UIIcon name="Lock" size={Math.round(lock * 0.55)} color={theme.colors.textTertiary} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  lock: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
});
