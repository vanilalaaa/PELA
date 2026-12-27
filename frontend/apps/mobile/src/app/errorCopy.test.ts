import { describe, expect, it } from 'vitest';
import vi from '../core/infrastructure/i18n/locales/vi.json';
import en from '../core/infrastructure/i18n/locales/en.json';
import { assistantView, generateFailure } from '../features/writing/application';
import { placementFollowUp, placementStartError } from '../features/placement/application/placementUseCases';
import { accountAlertKey, mapAccountError } from '../features/profile/application/accountRules';
import { goneMessage } from '../features/challenge/application/challengeUseCases';
import { pinSaveFailure } from '../features/gamification/application/badgeRules';
import { finalTestLoadError } from '../features/finalTest/application/finalTestUseCases';

/**
 * Chữ riêng cho 9 mã lỗi trước đây hiện câu chung (docs/ui/design-gaps.md GAP-140): mỗi mã → đúng khóa i18n, đúng câu đã duyệt
 * (vi), có bản en, đúng hành động kèm theo; mã lạ vẫn ra câu chung.
 */
type Dict = Record<string, unknown>;
const text = (dict: Dict, key: string): string | undefined =>
  key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Dict)[k] : undefined), dict) as string | undefined;

const apiError = (status: number, code: string, details: unknown = null) => ({ status, code, details });

/** Khóa i18n mà màn hiện cho một lỗi, đi qua đúng hàm ánh xạ màn đang dùng. */
const keyOf = {
  writing: (e: unknown) =>
    `writing.assistant.${assistantView({ online: true, generating: false, failed: generateFailure(e), hasTopic: true, otherMascot: false }).message}`,
  placement: (e: unknown) => `placement.error.${placementStartError(e)}`,
  account: (e: unknown) => {
    const m = mapAccountError(e);
    return m.kind === 'sameEmail' ? 'account.error.sameEmail' : accountAlertKey(m.kind);
  },
  challenge: (e: { code?: unknown }) => `challenge.${goneMessage(e.code)}`,
  badges: (e: unknown) => `badges.toast.${pinSaveFailure(e)}`,
  finalTest: (e: unknown) => (finalTestLoadError(e) === 'attemptInProgress' ? 'finalTest.error.attemptInProgress' : 'learning.state.errorUnknown'),
};

const CASES = [
  {
    code: 'NO_PROMPT_AVAILABLE',
    key: keyOf.writing(apiError(404, 'NO_PROMPT_AVAILABLE')),
    vi: 'Hiện chưa tạo được đề cho chủ đề {{topic}} ở trình độ của bạn. Vui lòng thử lại sau hoặc chọn chủ đề khác.',
  },
  {
    code: 'SURVEY_REQUIRED',
    key: keyOf.placement(apiError(409, 'SURVEY_REQUIRED')),
    vi: 'Bạn chưa hoàn tất khảo sát. Vui lòng làm khảo sát trước khi làm bài kiểm tra xếp lớp.',
  },
  { code: 'SAME_EMAIL', key: keyOf.account(apiError(422, 'SAME_EMAIL', [{ field: 'newEmail' }])), vi: 'Email mới phải khác email hiện tại.' },
  {
    code: 'ACCOUNT_NOT_DELETABLE',
    key: keyOf.account(apiError(409, 'ACCOUNT_NOT_DELETABLE')),
    vi: 'Tài khoản hiện không thể xóa. Nếu bạn vừa yêu cầu xóa trên thiết bị khác, vui lòng mở lại ứng dụng để xem trạng thái tài khoản.',
  },
  {
    code: 'CHALLENGE_NOT_FOUND',
    key: keyOf.challenge(apiError(404, 'CHALLENGE_NOT_FOUND')),
    vi: 'Không tìm thấy phiên thử thách này nên không nộp được. Vui lòng làm lại phiên mới.',
  },
  {
    code: 'BADGE_NOT_EARNED',
    key: keyOf.badges(apiError(422, 'BADGE_NOT_EARNED', { badgeIds: ['b1'] })),
    vi: 'Có huy hiệu chưa đạt nên chưa ghim được. Huy hiệu ghim được giữ nguyên.',
  },
  {
    code: 'ATTEMPT_IN_PROGRESS',
    key: keyOf.finalTest(apiError(409, 'ATTEMPT_IN_PROGRESS')),
    vi: 'Final Test đang làm dở nên chưa có kết quả. Vui lòng hoàn thành và nộp bài trước.',
  },
  {
    code: 'PLACEMENT_NOT_REQUIRED',
    key: keyOf.placement(apiError(409, 'PLACEMENT_NOT_REQUIRED')),
    vi: 'Bạn đã được xếp bậc nên không cần làm bài kiểm tra xếp lớp nữa. Vui lòng vào học từ Trang chủ.',
  },
  {
    code: 'PLACEMENT_UNAVAILABLE',
    key: keyOf.placement(apiError(503, 'PLACEMENT_UNAVAILABLE', { testedLevel: 'B1' })),
    vi: 'Bài kiểm tra xếp lớp cho trình độ của bạn chưa có đủ câu hỏi. Vui lòng thử lại sau hoặc chọn “Bắt đầu từ đầu”.',
  },
] as const;

describe('chữ riêng cho 9 mã lỗi', () => {
  it.each(CASES)('$code → $key, đúng câu đã duyệt, có bản en', ({ key, vi: approved }) => {
    expect(text(vi, key)).toBe(approved);
    expect(text(en, key)).toEqual(expect.any(String));
    expect(text(en, key)).not.toBe('');
  });

  it('câu theo quy ước chữ trong app: không chấm than, không "mình/nhé/nha"', () => {
    for (const { key } of CASES) {
      for (const dict of [vi, en]) expect(text(dict, key)).not.toMatch(/!|\bmình\b|\bnhé\b|\bnha\b/);
    }
  });

  it('nhãn nút "Bắt đầu từ đầu" trong câu PLACEMENT_UNAVAILABLE khớp đúng nhãn nút trên màn 11', () => {
    expect(text(vi, 'placement.error.unavailable')).toContain(`“${text(vi, 'placement.intro.fromBeginning')}”`);
    expect(text(en, 'placement.error.unavailable')).toContain(`“${text(en, 'placement.intro.fromBeginning')}”`);
  });

  it('tên bài dùng đúng tên trên màn 11 và màn Final Test', () => {
    const placementName = text(vi, 'placement.intro.title')!.toLowerCase();
    for (const key of ['placement.error.surveyRequired', 'placement.error.notRequired', 'placement.error.unavailable']) {
      expect(text(vi, key)!.toLowerCase()).toContain(placementName);
    }
    expect(text(vi, 'finalTest.intro.title')).toContain('Final Test');
    expect(text(vi, 'finalTest.error.attemptInProgress')).toContain('Final Test');
  });
});

describe('hành động kèm theo', () => {
  it('SURVEY_REQUIRED → "Làm khảo sát"; PLACEMENT_NOT_REQUIRED → "Vào học"; PLACEMENT_UNAVAILABLE và lỗi khác không có nút', () => {
    expect(placementFollowUp(placementStartError(apiError(409, 'SURVEY_REQUIRED')))).toBe('survey');
    expect(placementFollowUp(placementStartError(apiError(409, 'PLACEMENT_NOT_REQUIRED')))).toBe('home');
    expect(placementFollowUp(placementStartError(apiError(503, 'PLACEMENT_UNAVAILABLE')))).toBeNull();
    expect(placementFollowUp(placementStartError(apiError(500, 'X')))).toBeNull();
    expect(text(vi, 'placement.error.toSurvey')).toBe('Làm khảo sát');
    expect(text(vi, 'placement.error.toHome')).toBe('Vào học');
  });

  it('SAME_EMAIL báo dưới ô Email mới (cùng câu với kiểm tra trên máy), không thành banner', () => {
    expect(mapAccountError(apiError(422, 'SAME_EMAIL'))).toEqual({ kind: 'sameEmail' });
  });

  it('NO_PROMPT_AVAILABLE giữ nút tạo đề bấm được (không thêm hành động)', () => {
    const view = assistantView({ online: true, generating: false, failed: generateFailure(apiError(404, 'NO_PROMPT_AVAILABLE')), hasTopic: true, otherMascot: false });
    expect(view).toMatchObject({ kind: 'error', message: 'noPrompt', disabled: false });
  });
});

describe('mã chưa biết vẫn ra câu chung', () => {
  const unknown = apiError(409, 'SOMETHING_NEW');
  it.each([
    ['Luyện viết', keyOf.writing(unknown), 'writing.assistant.error'],
    ['11 Bài kiểm tra xếp lớp', keyOf.placement(unknown), 'placement.error.unknown'],
    ['Tài khoản', keyOf.account(unknown), 'account.alert.unknown'],
    ['Thử thách (404 khác)', keyOf.challenge(apiError(404, 'SOMETHING_NEW')), 'challenge.expired'],
    ['Huy hiệu', keyOf.badges(unknown), 'badges.toast.saveFailed'],
    ['Final Test', keyOf.finalTest(unknown), 'learning.state.errorUnknown'],
  ])('%s → %s', (_screen, key, expected) => {
    expect(key).toBe(expected);
    expect(text(vi, key)).toEqual(expect.any(String));
  });
});
