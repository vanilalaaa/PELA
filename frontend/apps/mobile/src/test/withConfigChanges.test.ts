import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import app from '../../app.json';

/**
 * GAP-98: config plugin thêm `fontScale` vào android:configChanges của MainActivity để đổi cỡ chữ hệ thống không tạo lại
 * Activity (trước đây app quay về Trang chủ). android/ do prebuild sinh, không commit, nên kiểm plugin thay cho manifest.
 */
const require = createRequire(import.meta.url);
const plugin = require('../../plugins/withConfigChanges.js') as {
  mergeConfigChanges: (current: string | undefined, values: string[]) => string;
  addConfigChanges: (manifest: Manifest, values?: string[]) => Manifest;
  DEFAULT_VALUES: string[];
};

type Activity = { $: Record<string, string> };
type Manifest = { manifest: { $: Record<string, string>; application: { $: Record<string, string>; activity: Activity[] }[] } };

/** Cấu hình Expo SDK 58 sinh cho MainActivity (đọc từ android/app/src/main/AndroidManifest.xml của prebuild). */
const EXPO_DEFAULT = 'keyboard|keyboardHidden|orientation|screenSize|screenLayout|uiMode|smallestScreenSize|assetsPaths|locale|layoutDirection';

const manifest = (configChanges?: string): Manifest => ({
  manifest: {
    $: { 'xmlns:android': 'http://schemas.android.com/apk/res/android' },
    application: [
      {
        $: { 'android:name': '.MainApplication' },
        activity: [
          { $: { 'android:name': '.SomeOtherActivity', 'android:configChanges': 'orientation' } },
          { $: { 'android:name': '.MainActivity', ...(configChanges === undefined ? {} : { 'android:configChanges': configChanges }) } },
        ],
      },
    ],
  },
});
const configChangesOf = (m: Manifest, name = '.MainActivity') =>
  m.manifest.application[0]?.activity.find((a) => a.$['android:name'] === name)?.$['android:configChanges'];

describe('withConfigChanges (GAP-98)', () => {
  it('mặc định chỉ thêm fontScale', () => {
    expect(plugin.DEFAULT_VALUES).toEqual(['fontScale']);
  });

  it('thêm fontScale vào cuối, giữ nguyên thứ tự các giá trị Expo đã có', () => {
    const m = plugin.addConfigChanges(manifest(EXPO_DEFAULT));
    expect(configChangesOf(m)).toBe(`${EXPO_DEFAULT}|fontScale`);
  });

  it('chạy hai lần (prebuild lại) không lặp giá trị', () => {
    const once = plugin.addConfigChanges(manifest(EXPO_DEFAULT));
    const twice = plugin.addConfigChanges(once);
    expect(configChangesOf(twice)).toBe(`${EXPO_DEFAULT}|fontScale`);
    expect(configChangesOf(twice)?.split('|').filter((v) => v === 'fontScale')).toHaveLength(1);
  });

  it('MainActivity chưa có configChanges: tạo mới; chỉ sửa MainActivity, không đụng Activity khác', () => {
    const m = plugin.addConfigChanges(manifest());
    expect(configChangesOf(m)).toBe('fontScale');
    expect(configChangesOf(m, '.SomeOtherActivity')).toBe('orientation');
  });

  it('nhận danh sách giá trị khác (ví dụ thêm density), vẫn không lặp', () => {
    expect(plugin.mergeConfigChanges('uiMode|fontScale', ['fontScale', 'density'])).toBe('uiMode|fontScale|density');
    expect(plugin.mergeConfigChanges('', ['fontScale'])).toBe('fontScale');
  });

  it('app.json khai plugin', () => {
    expect(app.expo.plugins).toContain('./plugins/withConfigChanges');
  });
});
