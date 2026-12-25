import { describe, expect, it } from 'vitest';
import { assistantView, failureForTopic, generateFailure, type AssistantInput } from './assistant';

const base: AssistantInput = { online: true, generating: false, failed: false, hasTopic: true, otherMascot: false };

describe('assistantView: thẻ Trợ lý tạo đề', () => {
  it('bình thường: dáng guide, nút bấm được', () => {
    expect(assistantView(base)).toEqual({ kind: 'idle', message: 'idle', pose: 'guide', showMascot: true, loading: false, disabled: false });
  });

  it('đang tạo: dáng analyze, nút loading', () => {
    expect(assistantView({ ...base, generating: true })).toEqual({ kind: 'generating', message: 'generating', pose: 'analyze', showMascot: true, loading: true, disabled: false });
  });

  it('lỗi: dáng comfort, nút Thử lại bấm được', () => {
    expect(assistantView({ ...base, failed: 'error' })).toEqual({ kind: 'error', message: 'error', pose: 'comfort', showMascot: true, loading: false, disabled: false });
    expect(assistantView({ ...base, failed: 'noPrompt' })).toMatchObject({ kind: 'error', message: 'noPrompt', disabled: false });
  });

  it('mất mạng: dáng comfort, nút tắt; ưu tiên hơn lỗi và đang tạo', () => {
    const offline = { kind: 'offline', message: 'offline', pose: 'comfort', showMascot: true, loading: false, disabled: true };
    expect(assistantView({ ...base, online: false })).toEqual(offline);
    expect(assistantView({ ...base, online: false, failed: 'error', generating: true })).toEqual(offline);
  });

  it('Hub đang có mascot khác thì ẩn Thỏ; chưa chọn chủ đề thì tắt nút', () => {
    expect(assistantView({ ...base, otherMascot: true }).showMascot).toBe(false);
    expect(assistantView({ ...base, hasTopic: false }).disabled).toBe(true);
  });

  it('chưa có chủ đề (danh sách chủ đề lỗi/rỗng): câu riêng, không chèn tên chủ đề rỗng', () => {
    expect(assistantView({ ...base, hasTopic: false })).toMatchObject({ kind: 'idle', message: 'noTopic', disabled: true });
  });
});

describe('generateFailure: mã lỗi khi tạo đề', () => {
  it('404 NO_PROMPT_AVAILABLE có câu riêng; mã khác và mã lạ dùng câu chung', () => {
    expect(generateFailure({ status: 404, code: 'NO_PROMPT_AVAILABLE' })).toBe('noPrompt');
    expect(generateFailure({ status: 503, code: 'AI_UNAVAILABLE' })).toBe('error');
    expect(generateFailure({ status: 404, code: 'SOMETHING_NEW' })).toBe('error');
    expect(generateFailure(null)).toBe('error');
  });
});

describe('failureForTopic: lỗi tạo đề chỉ áp cho chủ đề vừa yêu cầu', () => {
  const noPrompt = { status: 404, code: 'NO_PROMPT_AVAILABLE' };

  it('vẫn ở chủ đề đã yêu cầu: hiện lỗi theo mã', () => {
    expect(failureForTopic('Travel', 'Travel', noPrompt)).toBe('noPrompt');
    expect(failureForTopic('Travel', 'Travel', { status: 503, code: 'AI_UNAVAILABLE' })).toBe('error');
  });

  it('đã đổi chủ đề trong lúc chờ (tạo cho Travel, đang ở Food): bỏ lỗi, không báo noPrompt cho Food', () => {
    expect(failureForTopic('Travel', 'Food', noPrompt)).toBeNull();
    expect(failureForTopic('Travel', null, noPrompt)).toBeNull();
  });
});
