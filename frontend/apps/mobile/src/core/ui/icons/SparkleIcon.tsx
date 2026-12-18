import React from 'react';
import { useTheme } from '../theme';
import { IconLayers } from './IconLayers';
import type { IconLayer } from './uiIconData';

/**
 * Icon tia sáng cho nhãn "do AI tạo". Bộ UIIcon trên Figma (473:5427) chưa có glyph này và design system chưa có kiểu nhãn
 * AI (GAP-84): vẽ theo khuôn UIIcon (khung 24, màu qua `currentColor`), một sao bốn cánh lớn và một sao nhỏ.
 */
const SPARKLE: readonly IconLayer[] = [
  {
    x: 2,
    y: 4,
    w: 16,
    h: 16,
    xml: `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M8 0C8.5 4.2 11.8 7.5 16 8C11.8 8.5 8.5 11.8 8 16C7.5 11.8 4.2 8.5 0 8C4.2 7.5 7.5 4.2 8 0Z" fill="currentColor"/>
</svg>`,
  },
  {
    x: 15,
    y: 2,
    w: 7,
    h: 7,
    xml: `<svg width="7" height="7" viewBox="0 0 7 7" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M3.5 0C3.7 1.8 5.2 3.3 7 3.5C5.2 3.7 3.7 5.2 3.5 7C3.3 5.2 1.8 3.7 0 3.5C1.8 3.3 3.3 1.8 3.5 0Z" fill="currentColor"/>
</svg>`,
  },
];

export interface SparkleIconProps {
  size?: number;
  /** Mặc định color/text/secondary như UIIcon. */
  color?: string;
}

export function SparkleIcon({ size = 24, color }: SparkleIconProps) {
  const theme = useTheme();
  return <IconLayers layers={SPARKLE} size={size} color={color ?? theme.colors.textSecondary} />;
}
