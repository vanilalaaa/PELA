import { describe, expect, it } from 'vitest';
import { createPatchQueue } from './patchQueue';

interface Pref {
  push: boolean;
  streak: boolean;
}

function deferred() {
  let resolve!: () => void;
  let reject!: () => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createPatchQueue', () => {
  it('gửi lần lượt từng PATCH theo thứ tự bấm, lần sau chờ lần trước', async () => {
    const calls: Array<Partial<Pref>> = [];
    const gates = [deferred(), deferred()];
    const q = createPatchQueue<Pref>((p) => {
      calls.push(p);
      return gates[calls.length - 1]!.promise;
    });
    const a = q.submit({ push: true });
    const b = q.submit({ push: false });
    await Promise.resolve();
    expect(calls).toEqual([{ push: true }]); // lần hai chưa được gửi
    gates[0]!.resolve();
    expect(await a).toEqual({ ok: true });
    await Promise.resolve();
    await Promise.resolve();
    expect(calls).toEqual([{ push: true }, { push: false }]);
    gates[1]!.resolve();
    expect(await b).toEqual({ ok: true });
  });

  it('bấm nhanh hai lần, lần đầu lỗi: không hoàn tác đè lên giá trị của lần bấm sau', async () => {
    const first = deferred();
    let n = 0;
    const q = createPatchQueue<Pref>(() => (n++ === 0 ? first.promise : Promise.resolve()));
    const a = q.submit({ push: true });
    const b = q.submit({ push: false });
    first.reject();
    expect(await a).toEqual({ ok: false, revert: {} }); // lần bấm sau đang giữ khoá push
    expect(await b).toEqual({ ok: true });
  });

  it('lần bấm cuối lỗi thì trả về giá trị server đã xác nhận gần nhất', async () => {
    let n = 0;
    const q = createPatchQueue<Pref>(() => (n++ === 1 ? Promise.reject(new Error('x')) : Promise.resolve()));
    expect(await q.submit({ push: true })).toEqual({ ok: true });
    expect(await q.submit({ push: false })).toEqual({ ok: false, revert: { push: true } });
  });

  it('chưa từng xác nhận thì hoàn tác về giá trị đã tải (undefined)', async () => {
    const q = createPatchQueue<Pref>(() => Promise.reject(new Error('x')));
    const r = await q.submit({ streak: true });
    expect(r).toEqual({ ok: false, revert: { streak: undefined } });
    expect('streak' in (r as { revert: object }).revert).toBe(true);
  });

  it('một lần lỗi không chặn các lần sau; khoá khác nhau không ảnh hưởng nhau', async () => {
    const calls: Array<Partial<Pref>> = [];
    let n = 0;
    const q = createPatchQueue<Pref>((p) => {
      calls.push(p);
      return n++ === 0 ? Promise.reject(new Error('x')) : Promise.resolve();
    });
    const a = q.submit({ push: true });
    const b = q.submit({ streak: true });
    expect((await a).ok).toBe(false);
    expect(await b).toEqual({ ok: true });
    expect(calls).toEqual([{ push: true }, { streak: true }]);
  });
});
