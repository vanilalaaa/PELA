import { describe, expect, it } from 'vitest';
import { FEATURES, dataSources, resolveDataSource } from './dataSources';

const URL = 'http://h/v1';

describe('resolveDataSource', () => {
  it('theo bảng khi có backend và không ép mock', () => {
    expect(resolveDataSource('auth', { forced: undefined, apiBaseUrl: URL })).toBe('api');
    expect(resolveDataSource('roadmap', { forced: undefined, apiBaseUrl: URL })).toBe('api');
    expect(resolveDataSource('social', { forced: undefined, apiBaseUrl: URL })).toBe('mock');
  });
  it('EXPO_PUBLIC_DATA_SOURCE=mock ép mọi tính năng dùng mock', () => {
    for (const f of FEATURES) expect(resolveDataSource(f, { forced: ' MOCK ', apiBaseUrl: URL })).toBe('mock');
  });
  it('chưa có base URL → mock', () => {
    expect(resolveDataSource('writing', { forced: undefined, apiBaseUrl: null })).toBe('mock');
  });
  it('chỉ auth, challenge, finalTest, home, leaderboard, lesson, listening, profile, roadmap, settings, streak và writing là api (đã có Api repository; endpoint trong openapi hoặc Bảng 6.x)', () => {
    expect(FEATURES.filter((f) => dataSources[f] === 'api').sort()).toEqual(['auth', 'challenge', 'finalTest', 'home', 'leaderboard', 'lesson', 'listening', 'profile', 'roadmap', 'settings', 'streak', 'writing']);
    expect(FEATURES).toHaveLength(19);
  });
  it('account có trong bảng và đang chạy mock', () => {
    expect(dataSources.account).toBe('mock');
    expect(resolveDataSource('account', { forced: undefined, apiBaseUrl: URL })).toBe('mock');
  });
});
