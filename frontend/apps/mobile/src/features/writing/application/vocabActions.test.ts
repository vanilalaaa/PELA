import { describe, expect, it, vi } from 'vitest';
import { runVocabAction } from './vocabActions';

const api = (add: () => Promise<unknown>, dismiss: () => Promise<unknown> = add) => ({
  addVocabSuggestion: vi.fn(add),
  dismissVocabSuggestion: vi.fn(dismiss),
});
const reject = (err: unknown) => () => Promise.reject(err);

describe('runVocabAction: Thêm / Bỏ qua từ đáng học', () => {
  it('thành công: trả trạng thái server (added, auto_added, dismissed)', async () => {
    expect(await runVocabAction(api(async () => ({ status: 'added' })) as never, 'add', 's1')).toEqual({ kind: 'done', status: 'added' });
    expect(await runVocabAction(api(async () => ({ status: 'auto_added' })) as never, 'add', 's1')).toEqual({ kind: 'done', status: 'auto_added' });
    const w = api(async () => ({}), async () => ({ status: 'dismissed' }));
    expect(await runVocabAction(w as never, 'dismiss', 's1')).toEqual({ kind: 'done', status: 'dismissed' });
    expect(w.dismissVocabSuggestion).toHaveBeenCalledWith('s1');
  });

  it('409: hiện theo trạng thái đã có trên server', async () => {
    expect(await runVocabAction(api(reject({ status: 409, code: 'SUGGESTION_DISMISSED' })) as never, 'add', 's1')).toEqual({ kind: 'conflict', status: 'dismissed' });
    expect(await runVocabAction(api(reject({ status: 409, code: 'SUGGESTION_ALREADY_ADDED' })) as never, 'dismiss', 's1')).toEqual({ kind: 'conflict', status: 'added' });
  });

  it('404 → notFound; mạng → failed offline; lỗi khác → failed', async () => {
    expect(await runVocabAction(api(reject({ status: 404, code: 'SUGGESTION_NOT_FOUND' })) as never, 'add', 's1')).toEqual({ kind: 'notFound' });
    expect(await runVocabAction(api(reject({ status: 0, code: 'NETWORK_ERROR' })) as never, 'add', 's1')).toEqual({ kind: 'failed', offline: true });
    expect(await runVocabAction(api(reject({ status: 500, code: 'INTERNAL_ERROR' })) as never, 'add', 's1')).toEqual({ kind: 'failed', offline: false });
  });
});
