import { describe, expect, it } from 'vitest';
import { hidesTabBar } from './tabBarVisibility';

describe('hidesTabBar', () => {
  it.each(['ListeningSession', 'ListeningResult', 'WritingCompose', 'WritingGrading', 'WritingResult'])('ẩn thanh tab ở %s', (route) => {
    expect(hidesTabBar(route)).toBe(true);
  });
  it.each([undefined, 'PracticeHome', 'ListeningTopics', 'ListeningClips', 'WritingHub'])('giữ thanh tab ở %s', (route) => {
    expect(hidesTabBar(route)).toBe(false);
  });
});
