import { describe, expect, it, vi } from 'vitest';
import { ApiRequestError } from './ApiRequestError';
import { call, isFetchFailure } from './createApiClient';

describe('call(): chỉ lỗi mạng thật mới thành "không kết nối được máy chủ"', () => {
  it.each([
    ['RN polyfill', new TypeError('Network request failed')],
    ['trình duyệt', new TypeError('Failed to fetch')],
    ['Safari', new TypeError('Load failed')],
    ['Node (undici)', new TypeError('fetch failed')],
    ['expo/fetch FetchError', new Error('fetch failed: java.net.ConnectException: Failed to connect to localhost/127.0.0.1:8080')],
  ])('fetch bị từ chối (%s) → ApiRequestError NETWORK_ERROR, status 0', async (_, cause) => {
    expect(isFetchFailure(cause)).toBe(true);
    await expect(call(() => Promise.reject(cause))).rejects.toMatchObject({ name: 'ApiRequestError', status: 0, code: 'NETWORK_ERROR' });
  });

  it('bị hủy hoặc quá thời gian chờ → TIMEOUT, status 0', async () => {
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    await expect(call(() => Promise.reject(abort))).rejects.toMatchObject({ status: 0, code: 'TIMEOUT' });
  });

  it('lỗi JavaScript khi đọc phản hồi → ném nguyên lỗi (màn hiện câu lỗi chung), không thành lỗi mạng; bản dev ghi log', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('__DEV__', true);
    const bug = new TypeError("Cannot read property 'cefrLevel' of undefined");
    expect(isFetchFailure(bug)).toBe(false);
    await expect(call(() => Promise.reject(bug))).rejects.toBe(bug);
    expect(warn).toHaveBeenCalledWith('[api] lỗi khi xử lý lời gọi API', 'TypeError', bug.message);
    const parse = new SyntaxError('JSON Parse error: Unexpected character: <');
    await expect(call(() => Promise.reject(parse))).rejects.toBe(parse);
    vi.unstubAllGlobals();
    warn.mockRestore();
  });

  it('lỗi API (ApiRequestError) đi qua nguyên vẹn', async () => {
    const api = new ApiRequestError(401, 'INVALID_TOKEN', 'Access token is invalid or expired');
    await expect(call(() => Promise.reject(api))).rejects.toBe(api);
  });
});
