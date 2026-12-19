import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
const listeners: ((s: { playing: boolean; didJustFinish: boolean }) => void)[] = [];
const fakePlayer = {
  addListener: (_: string, l: (s: { playing: boolean; didJustFinish: boolean }) => void) => void listeners.push(l),
  replace: (src: unknown) => void calls.push(`replace:${String(src)}`),
  seekTo: async (s: number) => void calls.push(`seekTo:${s}`),
  setPlaybackRate: (r: number) => void calls.push(`rate:${r}`),
  play: () => void calls.push('play'),
  pause: () => void calls.push('pause'),
};

vi.mock('expo-audio', () => ({ createAudioPlayer: () => fakePlayer }));
vi.mock('expo-file-system', () => ({
  Directory: class {
    exists = false;
    create() {}
    delete() {}
  },
  File: class {
    exists = false;
    uri = 'file:///x';
    static downloadFileAsync = async () => undefined;
  },
  Paths: { document: '/doc' },
}));

import { createExpoAudioPlayer } from './expoAudioPlayer';

beforeEach(() => {
  calls.length = 0;
  listeners.length = 0;
});

describe('expoAudioPlayer: hành vi của Lesson không đổi', () => {
  it('play(url, rate): thay nguồn, về đầu, đặt tốc độ rồi phát; stop tạm dừng', async () => {
    const p = createExpoAudioPlayer();
    await p.play('https://a/b.mp3', 1.5);
    expect(calls).toEqual(['replace:https://a/b.mp3', 'seekTo:0', 'rate:1.5', 'play']);
    calls.length = 0;
    p.stop();
    expect(calls).toEqual(['pause']);
  });

  it('play không có rate mặc định 1; nguồn mock không biết thì ném AUDIO_NOT_FOUND', async () => {
    const p = createExpoAudioPlayer();
    await p.play('https://a/b.mp3');
    expect(calls).toContain('rate:1');
    await expect(p.play('mock://audio/missing')).rejects.toThrow('AUDIO_NOT_FOUND');
  });

  it('subscribe báo đang phát rồi dừng khi phát xong', async () => {
    const p = createExpoAudioPlayer();
    const seen: boolean[] = [];
    p.subscribe((v) => seen.push(v));
    await p.play('https://a/b.mp3');
    listeners[0]!({ playing: false, didJustFinish: true });
    expect(seen).toEqual([true, false]);
  });
});

describe('expoAudioPlayer: tạm dừng, tiếp tục, đổi tốc độ (Listening)', () => {
  it('pause giữ vị trí, resume phát tiếp không về đầu và dùng tốc độ hiện tại', async () => {
    const p = createExpoAudioPlayer();
    await p.play('https://a/b.mp3', 0.5);
    calls.length = 0;
    p.pause();
    p.resume();
    expect(calls).toEqual(['pause', 'rate:0.5', 'play']);
  });

  it('setRate đổi tốc độ ngay và resume dùng tốc độ mới', async () => {
    const p = createExpoAudioPlayer();
    await p.play('https://a/b.mp3');
    calls.length = 0;
    p.setRate(1.5);
    p.pause();
    p.resume();
    expect(calls).toEqual(['rate:1.5', 'pause', 'rate:1.5', 'play']);
  });

  it('pause khi không phát và resume khi chưa có nguồn thì bỏ qua', () => {
    const p = createExpoAudioPlayer();
    p.pause();
    p.resume();
    expect(calls).toEqual([]);
  });
});
