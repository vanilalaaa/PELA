import { describe, expect, it } from 'vitest';
import { advanceElapsed, canStartPlay, onPlaybackEnded, onPlaybackFailed, playbackFraction, pressPlay, replaysLeft } from './playback';

describe('pressPlay', () => {
  it('chờ hoặc đã phát xong: phát từ đầu nếu còn lượt', () => {
    expect(pressPlay('idle', true)).toEqual({ phase: 'playing', action: 'play' });
    expect(pressPlay('finished', true)).toEqual({ phase: 'playing', action: 'play' });
  });

  it('hết lượt nghe lại thì không làm gì', () => {
    expect(pressPlay('finished', false)).toEqual({ phase: 'finished', action: 'none' });
  });

  it('đang phát thì tạm dừng; đang tạm dừng thì phát tiếp và không cần lượt (không tính nghe lại)', () => {
    expect(pressPlay('playing', false)).toEqual({ phase: 'paused', action: 'pause' });
    expect(pressPlay('paused', false)).toEqual({ phase: 'playing', action: 'resume' });
  });
});

describe('vòng đời phát', () => {
  it('trình phát dừng khi đang phát là phát xong; đang tạm dừng thì giữ nguyên', () => {
    expect(onPlaybackEnded('playing')).toBe('finished');
    expect(onPlaybackEnded('paused')).toBe('paused');
    expect(onPlaybackEnded('idle')).toBe('idle');
  });

  it('lỗi phát đưa về trạng thái chờ', () => {
    expect(onPlaybackFailed()).toBe('idle');
  });
});

describe('lượt nghe lại', () => {
  it('replaysLeft và canStartPlay theo số lần đã phát', () => {
    expect([0, 1, 2, 3, 4].map((n) => replaysLeft(n))).toEqual([3, 3, 2, 1, 0]);
    expect([0, 1, 2, 3, 4, 5].map((n) => canStartPlay(n))).toEqual([true, true, true, true, false, false]);
  });
});

describe('advanceElapsed', () => {
  it('cộng theo tốc độ phát', () => {
    expect(advanceElapsed(1000, 250, 1)).toBe(1250);
    expect(advanceElapsed(1000, 250, 0.5)).toBe(1125);
    expect(advanceElapsed(1000, 250, 1.5)).toBe(1375);
  });
  it('giá trị âm hoặc tốc độ không hợp lệ không làm lùi', () => {
    expect(advanceElapsed(-5, -10, 1)).toBe(0);
    expect(advanceElapsed(100, 100, 0)).toBe(200);
  });
});

describe('playbackFraction', () => {
  it('theo thời gian đã phát trên độ dài bài, chặn 0–1', () => {
    expect(playbackFraction('playing', 0, 10)).toBe(0);
    expect(playbackFraction('playing', 2500, 10)).toBe(0.25);
    expect(playbackFraction('paused', 99_000, 10)).toBe(1);
  });
  it('phát xong thì đầy; chưa biết độ dài thì 0', () => {
    expect(playbackFraction('finished', 0, 10)).toBe(1);
    expect(playbackFraction('finished', 0, null)).toBe(1);
    expect(playbackFraction('playing', 500, null)).toBe(0);
    expect(playbackFraction('playing', 500, 0)).toBe(0);
  });
});
