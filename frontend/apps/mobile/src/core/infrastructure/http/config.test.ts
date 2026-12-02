import { describe, expect, it } from 'vitest';
import { resolveApiBaseUrl } from './config';

describe('resolveApiBaseUrl', () => {
  it('ghép /v1, bỏ dấu / cuối, không lặp /v1', () => {
    expect(resolveApiBaseUrl('http://10.0.0.2:8080/')).toBe('http://10.0.0.2:8080/v1');
    expect(resolveApiBaseUrl('http://h:8080/v1')).toBe('http://h:8080/v1');
  });
  it('trống → null (dùng mock)', () => {
    expect(resolveApiBaseUrl(undefined)).toBeNull();
    expect(resolveApiBaseUrl('  ')).toBeNull();
  });
});
