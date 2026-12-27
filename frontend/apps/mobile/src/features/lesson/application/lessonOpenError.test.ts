import { describe, expect, it } from 'vitest';
import { errorKind } from './lessonUseCases';

describe('lesson errorKind (GET /lessons/{lessonId})', () => {
  it('mất mạng, bài chưa mở, không tìm thấy, còn lại là lỗi chung', () => {
    expect(errorKind({ status: 0 })).toBe('network');
    expect(errorKind({ status: 409, code: 'LESSON_LOCKED' })).toBe('locked');
    expect(errorKind({ status: 404, code: 'LESSON_NOT_FOUND' })).toBe('notFound');
    expect(errorKind({ status: 404 })).toBe('notFound');
    expect(errorKind({ status: 500 })).toBe('unknown');
  });
});
