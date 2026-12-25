import { describe, expect, it } from 'vitest';
import { decideDraftPull, draftHash, sameDraftContent } from './draftSync';

const local = (text: string, title: string | null = null, submitted = false) => ({ text, title, submitted });
const ackOf = (text: string, title: string | null = null) => ({ updatedAt: '2026-12-25T01:00:00.000Z', hash: draftHash(title, text) });

describe('decideDraftPull (UC-14 E1)', () => {
  it('nháp còn chờ gửi: không ghi đè, không xóa', () => {
    expect(decideDraftPull({ local: local('máy'), incoming: { title: null, text: 'server' }, ack: null, pending: true })).toEqual({ apply: false, keepCopy: false });
    expect(decideDraftPull({ local: local('máy'), incoming: null, ack: ackOf('máy'), pending: true })).toEqual({ apply: false, keepCopy: false });
  });

  it('chưa có trên máy: ghi bản server; server xóa thì không có gì để làm', () => {
    expect(decideDraftPull({ local: null, incoming: { title: null, text: 'server' }, ack: null, pending: false })).toEqual({ apply: true, keepCopy: false });
    expect(decideDraftPull({ local: null, incoming: null, ack: null, pending: false })).toEqual({ apply: false, keepCopy: false });
  });

  it('bản trên máy server đã xác nhận: server mới hơn thì ghi đè, server xóa thì xóa, không cần bản sao', () => {
    expect(decideDraftPull({ local: local('v1'), incoming: { title: null, text: 'v2' }, ack: ackOf('v1'), pending: false })).toEqual({ apply: true, keepCopy: false });
    expect(decideDraftPull({ local: local('v1'), incoming: null, ack: ackOf('v1'), pending: false })).toEqual({ apply: true, keepCopy: false });
  });

  it('cùng nội dung: ghi (cập nhật mốc), không cần bản sao', () => {
    expect(decideDraftPull({ local: local('same', 'T'), incoming: { title: 'T', text: 'same' }, ack: null, pending: false })).toEqual({ apply: true, keepCopy: false });
  });

  it('trên máy có nội dung server chưa xác nhận mà bị đổi hoặc xóa: giữ bản sao', () => {
    expect(decideDraftPull({ local: local('v1 sửa'), incoming: { title: null, text: 'v2' }, ack: ackOf('v1'), pending: false })).toEqual({ apply: true, keepCopy: true });
    expect(decideDraftPull({ local: local('v1 sửa'), incoming: null, ack: ackOf('v1'), pending: false })).toEqual({ apply: true, keepCopy: true });
    expect(decideDraftPull({ local: local('mới', 'Tiêu đề khác'), incoming: { title: 'T', text: 'mới' }, ack: null, pending: false })).toEqual({ apply: true, keepCopy: true });
  });

  it('nháp cũ chỉ có trên máy, chưa từng gửi: nhận vào outbox, không xóa; nháp rỗng thì bỏ được', () => {
    expect(decideDraftPull({ local: local('cũ'), incoming: null, ack: null, pending: false })).toEqual({ apply: false, keepCopy: false, adopt: true });
    expect(decideDraftPull({ local: local('  '), incoming: null, ack: null, pending: false })).toEqual({ apply: true, keepCopy: false });
  });

  it('bản chụp bài đã nộp (chỉ ở máy): không đụng', () => {
    expect(decideDraftPull({ local: local('x', null, true), incoming: null, ack: null, pending: false })).toEqual({ apply: false, keepCopy: false });
  });

  it('so nội dung theo tiêu đề và chữ', () => {
    expect(sameDraftContent({ title: null, text: 'a' }, { title: null, text: 'a' })).toBe(true);
    expect(sameDraftContent({ title: 'x', text: 'a' }, { title: null, text: 'a' })).toBe(false);
    expect(draftHash(null, 'a')).toBe(draftHash('', 'a'));
  });
});
