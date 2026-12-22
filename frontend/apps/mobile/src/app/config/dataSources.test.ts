import { describe, expect, it } from 'vitest';
import { FEATURES, dataSources, resolveDataSource } from './dataSources';

const URL = 'http://h/v1';

describe('resolveDataSource', () => {
  it('theo bảng khi có backend và không ép mock', () => {
    expect(resolveDataSource('auth', { forced: undefined, apiBaseUrl: URL })).toBe('api');
    expect(resolveDataSource('roadmap', { forced: undefined, apiBaseUrl: URL })).toBe('api');
    expect(resolveDataSource('sync', { forced: undefined, apiBaseUrl: URL })).toBe('mock');
  });
  it('EXPO_PUBLIC_DATA_SOURCE=mock ép mọi tính năng dùng mock', () => {
    for (const f of FEATURES) expect(resolveDataSource(f, { forced: ' MOCK ', apiBaseUrl: URL })).toBe('mock');
  });
  it('chưa có base URL → mock', () => {
    expect(resolveDataSource('writing', { forced: undefined, apiBaseUrl: null })).toBe('mock');
  });
  it('chỉ account, auth, challenge, finalTest, gamification, home, leaderboard, lesson, level, listening, onboarding, placement, profile, roadmap, settings, social, streak và writing là api (đã có Api repository; endpoint trong openapi hoặc Bảng 6.x)', () => {
    expect(FEATURES.filter((f) => dataSources[f] === 'api').sort()).toEqual(['account', 'auth', 'challenge', 'finalTest', 'gamification', 'home', 'leaderboard', 'lesson', 'level', 'listening', 'onboarding', 'placement', 'profile', 'roadmap', 'settings', 'social', 'streak', 'writing']);
    expect(FEATURES).toHaveLength(19);
  });
  it('account chạy api khi có backend, mock khi không', () => {
    expect(resolveDataSource('account', { forced: undefined, apiBaseUrl: URL })).toBe('api');
    expect(resolveDataSource('account', { forced: undefined, apiBaseUrl: null })).toBe('mock');
  });
});
