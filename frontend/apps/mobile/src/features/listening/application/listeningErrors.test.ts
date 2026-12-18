import { describe, expect, it } from 'vitest';
import { isAudioReady, toListeningError } from './listeningErrors';

describe('toListeningError', () => {
  it('đổi mã lỗi openapi thành trạng thái màn', () => {
    expect(toListeningError({ status: 0 })).toEqual({ kind: 'network' });
    expect(toListeningError({ status: 404, code: 'CLIP_NOT_FOUND' })).toEqual({ kind: 'audioNotReady' });
    expect(toListeningError({ status: 409, code: 'SESSION_ID_CONFLICT' })).toEqual({ kind: 'conflict' });
    for (const code of ['ANSWERS_MISMATCH', 'INVALID_ANSWER', 'QUESTION_NOT_IN_CLIP']) {
      expect(toListeningError({ status: 422, code })).toEqual({ kind: 'answersMismatch' });
    }
    expect(toListeningError({ status: 500 })).toEqual({ kind: 'unknown' });
    expect(toListeningError(null)).toEqual({ kind: 'unknown' });
  });
});

describe('isAudioReady', () => {
  it('pending:// và URL rỗng là chưa sẵn sàng (API-52)', () => {
    expect(isAudioReady('pending://')).toBe(false);
    expect(isAudioReady('pending://clip-1')).toBe(false);
    expect(isAudioReady('')).toBe(false);
    expect(isAudioReady('  ')).toBe(false);
    expect(isAudioReady(null)).toBe(false);
    expect(isAudioReady('https://x/a.mp3')).toBe(true);
    expect(isAudioReady('mock://audio/uncle')).toBe(true);
  });
});
