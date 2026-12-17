import React from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import {
  thoPelaAnalyze,
  thoPelaCelebrate,
  thoPelaCheer,
  thoPelaComfort,
  thoPelaDroop,
  thoPelaGuide,
  thoPelaReassure,
  thoPelaVerify,
  thoPelaWave,
  thoPelaWelcome,
} from '../brand/brandSvgs';

export type MascotPose = 'verify' | 'comfort' | 'droop' | 'wave' | 'analyze' | 'reassure' | 'celebrate' | 'cheer' | 'welcome' | 'guide';

export interface MascotProps {
  /** Dáng Thỏ PELA; thêm dáng khác khi màn cần (Figma Thỏ PELA 456:1344: Wave, Reassure, Analyze…). */
  pose?: MascotPose;
  /** Chiều rộng; chiều cao theo tỉ lệ gốc của dáng. */
  width?: number;
  testID?: string;
}

const POSES = {
  verify: thoPelaVerify,
  comfort: thoPelaComfort,
  droop: thoPelaDroop,
  wave: thoPelaWave,
  analyze: thoPelaAnalyze,
  reassure: thoPelaReassure,
  celebrate: thoPelaCelebrate,
  cheer: thoPelaCheer,
  welcome: thoPelaWelcome,
  guide: thoPelaGuide,
} as const;

/** Linh vật Thỏ PELA (minh hoạ, ẩn với trình đọc màn hình). Mỗi màn chỉ một mascot (Figma). */
export function Mascot({ pose = 'verify', width, testID }: MascotProps) {
  const art = POSES[pose];
  const w = width ?? art.width;
  const h = (w * art.height) / art.width;
  return (
    <View testID={testID} style={{ width: w, height: h }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <SvgXml xml={art.xml} width={w} height={h} />
    </View>
  );
}
