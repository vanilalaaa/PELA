import { describe, expect, it } from 'vitest';
import { nativeGoogleEnabled } from './googleAvailability';

describe('nativeGoogleEnabled (GAP-134)', () => {
  it('Android có Web Client ID → bật', () => {
    expect(nativeGoogleEnabled('android', 'web-client-id')).toBe(true);
  });
  it('iOS (chưa cấu hình), web, hoặc thiếu Web Client ID → tắt', () => {
    expect(nativeGoogleEnabled('ios', 'web-client-id')).toBe(false);
    expect(nativeGoogleEnabled('web', 'web-client-id')).toBe(false);
    expect(nativeGoogleEnabled('android', null)).toBe(false);
    expect(nativeGoogleEnabled('android', '  ')).toBe(false);
  });
});
