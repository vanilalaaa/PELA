import { describe, expect, it } from 'vitest';
import { audioFileName } from './audio';

describe('audioFileName', () => {
  it('ổn định, an toàn, khác nhau theo URL', () => {
    const a = audioFileName('https://x.supabase.co/storage/v1/object/clip%201.mp3?token=abc');
    expect(a).toBe(audioFileName('https://x.supabase.co/storage/v1/object/clip%201.mp3?token=abc'));
    expect(a).toMatch(/^[a-z0-9]+_[a-zA-Z0-9._-]+$/);
    expect(a.endsWith('clip_201.mp3')).toBe(true);
    expect(audioFileName('https://a/b/one.mp3')).not.toBe(audioFileName('https://a/c/one.mp3'));
  });
});
