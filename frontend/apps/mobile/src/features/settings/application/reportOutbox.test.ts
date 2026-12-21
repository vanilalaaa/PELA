import { describe, expect, it } from 'vitest';
import { flushReports, isPermanentRejection, isTransientFailure, submitOrQueue } from './reportOutbox';
import type { AppReportOutbox } from './AppReportOutbox';
import type { AppReportInput } from './types';

const report = (id: string): AppReportInput => ({ reportId: id, category: 'bug', message: 'x', source: 'settings', context: {}, questionId: null, clipId: null });
const receipt = { reportId: 'r', status: 'open' as const, createdAt: '2026-12-20T00:00:00Z' };
const err = (status: number, code = 'X') => Object.assign(new Error(code), { status, code });

function memoryOutbox(): AppReportOutbox & { items: Record<string, AppReportInput[]> } {
  const items: Record<string, AppReportInput[]> = {};
  return {
    items,
    enqueue: async (u, r) => void ((items[u] ??= []).some((x) => x.reportId === r.reportId) || items[u]!.push(r)),
    pending: async (u) => [...(items[u] ?? [])],
    remove: async (u, id) => void (items[u] &&= items[u]!.filter((x) => x.reportId !== id)),
  };
}

describe('isTransientFailure', () => {
  it('mất mạng, hết giờ, 429, 5xx là tạm thời; 4xx khác thì không', () => {
    expect([err(0, 'NETWORK_ERROR'), err(0, 'TIMEOUT'), err(429), err(500), err(503)].every(isTransientFailure)).toBe(true);
    expect([err(422), err(409), err(404), err(401)].some(isTransientFailure)).toBe(false);
  });
});

describe('isPermanentRejection', () => {
  it('409 và mọi 422 là bị từ chối; 200 gửi lại là đã gửi nên không phải lỗi', () => {
    expect([err(409, 'REPORT_ID_CONFLICT'), err(422), err(422, 'ANY_OTHER_CODE')].every(isPermanentRejection)).toBe(true);
    expect([err(0, 'NETWORK_ERROR'), err(429), err(503), err(401)].some(isPermanentRejection)).toBe(false);
  });
});

describe('submitOrQueue', () => {
  it('gửi được thì không xếp hàng', async () => {
    const box = memoryOutbox();
    expect(await submitOrQueue('u', report('a'), async () => receipt, box)).toBe('sent');
    expect(box.items.u).toBeUndefined();
  });
  it('mất mạng thì xếp hàng một lần, bấm lại không nhân đôi', async () => {
    const box = memoryOutbox();
    const down = async () => {
      throw err(0, 'NETWORK_ERROR');
    };
    expect(await submitOrQueue('u', report('a'), down, box)).toBe('queued');
    expect(await submitOrQueue('u', report('a'), down, box)).toBe('queued');
    expect(box.items.u).toHaveLength(1);
  });
  it('server từ chối thì ném lỗi, không xếp hàng', async () => {
    const box = memoryOutbox();
    await expect(
      submitOrQueue('u', report('a'), async () => {
        throw err(422, 'VALIDATION_FAILED');
      }, box),
    ).rejects.toMatchObject({ status: 422 });
    expect(box.items.u).toBeUndefined();
  });
});

describe('flushReports', () => {
  it('gửi xong thì bỏ; lỗi tạm thời giữ; bị từ chối thì bỏ', async () => {
    const box = memoryOutbox();
    box.items.u = [report('ok'), report('later'), report('bad')];
    const send = async (r: AppReportInput) => {
      if (r.reportId === 'later') throw err(503);
      if (r.reportId === 'bad') throw err(422);
      return receipt;
    };
    expect(await flushReports('u', send, box)).toBe(1);
    expect(box.items.u?.map((r) => r.reportId)).toEqual(['later']);
  });
  it('409 REPORT_ID_CONFLICT bị từ chối nên bỏ; 401 giữ lại', async () => {
    const box = memoryOutbox();
    box.items.u = [report('dup'), report('auth')];
    const send = async (r: AppReportInput) => {
      throw r.reportId === 'dup' ? err(409, 'REPORT_ID_CONFLICT') : err(401);
    };
    expect(await flushReports('u', send, box)).toBe(0);
    expect(box.items.u?.map((r) => r.reportId)).toEqual(['auth']);
  });
  it('báo cáo xếp hàng khi đang gửi lại không bị mất', async () => {
    const box = memoryOutbox();
    box.items.u = [report('a')];
    const send = async () => {
      await box.enqueue('u', report('new')); // màn Báo lỗi xếp hàng giữa lúc đồng bộ nền đang chạy
      return receipt;
    };
    await flushReports('u', send, box);
    expect(box.items.u?.map((r) => r.reportId)).toEqual(['new']);
  });
  it('mỗi người dùng một hàng chờ riêng', async () => {
    const box = memoryOutbox();
    box.items.a = [report('1')];
    box.items.b = [report('2')];
    await flushReports('a', async () => receipt, box);
    expect(box.items.a).toEqual([]);
    expect(box.items.b).toHaveLength(1);
  });
});
