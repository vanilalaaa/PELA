import { describe, expect, it } from 'vitest';
import { saveWithin } from './leaveSave';

const never = () => new Promise<void>(() => undefined);
const now = () => Promise.resolve();

describe('saveWithin: lưu nháp khi rời màn có thời hạn', () => {
  it('lưu xong trước hạn → saved', async () => {
    expect(await saveWithin(async () => true, 500, never)).toBe('saved');
  });

  it('lưu báo không được hoặc ném lỗi → failed', async () => {
    expect(await saveWithin(async () => false, 500, never)).toBe('failed');
    expect(await saveWithin(async () => Promise.reject(new Error('db')), 500, never)).toBe('failed');
  });

  it('lưu treo quá hạn → timeout, không chờ tiếp', async () => {
    expect(await saveWithin(() => new Promise<boolean>(() => undefined), 500, now)).toBe('timeout');
  });

  it('chờ đúng thời hạn truyền vào', async () => {
    const waited: number[] = [];
    await saveWithin(() => new Promise<boolean>(() => undefined), 500, async (ms) => void waited.push(ms));
    expect(waited).toEqual([500]);
  });
});
