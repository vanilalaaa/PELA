import { describe, expect, it } from 'vitest';
import { resolveHubTab, shouldLoadMore } from './hubTabs';

describe('resolveHubTab', () => {
  it('tab màn trước yêu cầu thắng tab đã nhớ', () => {
    expect(resolveHubTab('submitted', 'prompts')).toBe('submitted');
    expect(resolveHubTab('prompts', 'submitted')).toBe('prompts');
  });

  it('không yêu cầu thì mở lại tab người học chọn lần trước', () => {
    expect(resolveHubTab(undefined, 'submitted')).toBe('submitted');
    expect(resolveHubTab(null, 'prompts')).toBe('prompts');
  });

  it('chưa có gì thì mở tab Đề bài', () => {
    expect(resolveHubTab(undefined, null)).toBe('prompts');
  });
});

describe('shouldLoadMore', () => {
  it('đang hiện danh sách, còn trang, không đang tải → tải trang tiếp', () => {
    expect(shouldLoadMore('list', true, 'idle')).toBe(true);
  });

  it('hết trang, đang tải hoặc vừa lỗi → không tải', () => {
    expect(shouldLoadMore('list', false, 'idle')).toBe(false);
    expect(shouldLoadMore('list', true, 'loading')).toBe(false);
    expect(shouldLoadMore('list', true, 'failed')).toBe(false);
  });

  it('chưa có danh sách (đang tải, lỗi, rỗng) → không tải', () => {
    expect(shouldLoadMore('loading', true, 'idle')).toBe(false);
    expect(shouldLoadMore('error', true, 'idle')).toBe(false);
    expect(shouldLoadMore('empty', true, 'idle')).toBe(false);
  });
});
