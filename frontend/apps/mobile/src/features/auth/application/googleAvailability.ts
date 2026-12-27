/**
 * Có bật Google Sign-In native không: cần Web Client ID và chỉ trên Android. iOS chưa cấu hình (GAP-134: thiếu iOS client ID,
 * `iosUrlScheme`), bật nút sẽ lỗi khi bấm, nên tắt và hiện nhãn "chưa hỗ trợ".
 */
export function nativeGoogleEnabled(platform: string, webClientId: string | null | undefined): boolean {
  return platform === 'android' && !!webClientId?.trim();
}
