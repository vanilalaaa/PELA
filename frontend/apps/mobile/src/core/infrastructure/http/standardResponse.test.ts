import { afterEach, describe, expect, it, vi } from 'vitest';
import { toStandardResponse } from '@pela/api-contract';
// @ts-expect-error: whatwg-fetch (polyfill fetch đi kèm React Native) không có khai báo kiểu; chỉ dùng trong test này.
import { Headers as WhatwgHeaders, Response as WhatwgResponse } from 'whatwg-fetch';

/** Giống FetchResponse của expo/fetch: không phải `instanceof Response`, đọc được chữ UTF-8. */
const expoLike = (status: number, body: string) =>
  ({ status, statusText: 'OK', headers: new WhatwgHeaders({ 'Content-Type': 'application/json' }), text: async () => body }) as unknown as Response;

describe('toStandardResponse với Response của whatwg-fetch (React Native)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('giữ đúng chữ tiếng Việt khi chép phản hồi của expo/fetch sang Response toàn cục', async () => {
    vi.stubGlobal('Response', WhatwgResponse);
    vi.stubGlobal('Headers', WhatwgHeaders);
    const body = JSON.stringify({ fullName: 'Huỳnh Văn', note: 'Đã xóa, khóa, hòa' });
    const out = await toStandardResponse(expoLike(200, body));
    expect(out).toBeInstanceOf(WhatwgResponse);
    expect(await out.json()).toEqual({ fullName: 'Huỳnh Văn', note: 'Đã xóa, khóa, hòa' });
    expect(out.headers.get('Content-Type')).toBe('application/json');
  });
});
