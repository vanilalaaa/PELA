import { describe, expect, it } from 'vitest';
import type { OutboxFate } from '../../../core/application/outboxFate';
import { applyReportFate, isPermanentRejection, isTransientFailure, submitOrQueue } from './reportOutbox';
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

describe('applyReportFate', () => {
  it.each([
    ['accepted', { kind: 'done', status: 'accepted', outcome: null }, []],
    ['duplicate', { kind: 'done', status: 'duplicate', outcome: null }, []],
    ['bị từ chối', { kind: 'drop', code: 'REPORT_ID_CONFLICT', details: null }, []],
    ['lỗi tạm', { kind: 'retry', code: 'INTERNAL_ERROR' }, ['a']],
    ['không có kết quả', { kind: 'unanswered' }, ['a']],
  ] as [string, OutboxFate, string[]][])('%s', async (_name, fate, left) => {
    const box = memoryOutbox();
    box.items.u = [report('a')];
    await applyReportFate('u', 'a', fate, box);
    expect(box.items.u?.map((r) => r.reportId)).toEqual(left);
  });
  it('chỉ xoá đúng báo cáo của đúng người dùng', async () => {
    const box = memoryOutbox();
    box.items.a = [report('1'), report('2')];
    box.items.b = [report('1')];
    await applyReportFate('a', '1', { kind: 'done', status: 'accepted', outcome: null }, box);
    expect(box.items.a?.map((r) => r.reportId)).toEqual(['2']);
    expect(box.items.b).toHaveLength(1);
  });
});
