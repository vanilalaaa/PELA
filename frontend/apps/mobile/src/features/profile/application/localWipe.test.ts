import { describe, expect, it } from 'vitest';
import { wipeLocalUserData } from './localWipe';

describe('wipeLocalUserData', () => {
  it('chạy đủ mọi bước theo thứ tự', async () => {
    const calls: string[] = [];
    const r = await wipeLocalUserData(['token', 'database', 'audio', 'memory'].map((name) => ({ name, run: async () => void calls.push(name) })));
    expect(calls).toEqual(['token', 'database', 'audio', 'memory']);
    expect(r.failed).toEqual([]);
  });

  it('một bước lỗi vẫn chạy các bước còn lại và báo tên bước lỗi', async () => {
    const calls: string[] = [];
    const r = await wipeLocalUserData([
      { name: 'token', run: async () => void calls.push('token') },
      { name: 'database', run: async () => Promise.reject(new Error('boom')) },
      { name: 'audio', run: async () => void calls.push('audio') },
    ]);
    expect(calls).toEqual(['token', 'audio']);
    expect(r.failed).toEqual(['database']);
  });
});
