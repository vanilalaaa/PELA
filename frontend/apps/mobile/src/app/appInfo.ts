import { Platform } from 'react-native';
import appConfig from '../../app.json';

/** Phiên bản app hiển thị ở Cài đặt và gửi kèm đánh giá, báo lỗi (một nguồn: app.json). */
export const APP_VERSION: string = appConfig.expo.version;

/** Thiết bị và hệ điều hành gửi kèm báo lỗi (UC-31); chỉ loại máy và phiên bản hệ điều hành, không định danh cá nhân. */
export function deviceContext(): { device: string; os: string } {
  const constants = Platform.constants as { Brand?: string; Model?: string } | undefined;
  const device = Platform.OS === 'android' ? [constants?.Brand, constants?.Model].filter(Boolean).join(' ') || 'android' : Platform.OS;
  return { device, os: `${Platform.OS} ${String(Platform.Version)}` };
}
