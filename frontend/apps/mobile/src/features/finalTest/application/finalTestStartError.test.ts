import { describe, expect, it } from 'vitest';
import { finalTestStartError } from './finalTestUseCases';

describe('finalTestStartError (openapi POST …/final-test/start)', () => {
  it('ánh xạ mã lỗi sang câu hiển thị', () => {
    expect(finalTestStartError({ status: 0 })).toBe('network');
    expect(finalTestStartError({ status: 409, code: 'FINAL_TEST_PASSED' })).toBe('passed');
    expect(finalTestStartError({ status: 409, code: 'LESSONS_INCOMPLETE' })).toBe('lessonsIncomplete');
    expect(finalTestStartError({ status: 409, code: 'TOPIC_LOCKED' })).toBe('locked');
    expect(finalTestStartError({ status: 423, code: 'FINAL_TEST_LOCKED' })).toBe('locked');
    expect(finalTestStartError({ status: 503, code: 'FINAL_TEST_UNAVAILABLE' })).toBe('unavailable');
    expect(finalTestStartError({ status: 500, code: 'INTERNAL_ERROR' })).toBe('unknown');
    expect(finalTestStartError(null)).toBe('unknown');
  });
});
