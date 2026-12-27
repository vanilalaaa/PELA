import { describe, expect, it } from 'vitest';
import { summarizeRejections } from './syncRejections';

describe('summarizeRejections', () => {
  it('chia theo câu chữ: quá hạn, bị từ chối khác, báo lỗi ứng dụng', () => {
    expect(
      summarizeRejections([
        { recordId: '1', kind: 'lesson_answers', code: 'OFFLINE_SESSION_EXPIRED' },
        { recordId: '2', kind: 'challenge_answers', code: 'OFFLINE_SESSION_EXPIRED' },
        { recordId: '3', kind: 'listening_answers', code: 'VALIDATION_FAILED' },
        { recordId: '4', kind: 'app_report', code: 'REPORT_ID_CONFLICT' },
      ]),
    ).toEqual({ expired: 2, invalid: 1, reports: 1, draftCopies: 0, draftsHeld: 0 });
    expect(summarizeRejections([])).toEqual({ expired: 0, invalid: 0, reports: 0, draftCopies: 0, draftsHeld: 0 });
  });

  it('nháp Writing: giữ bản sao và chưa lưu được lên server tách riêng, không tính là bài bị từ chối', () => {
    expect(
      summarizeRejections([
        { recordId: '1', kind: 'writing_draft', code: 'DRAFT_COPY_KEPT' },
        { recordId: '2', kind: 'writing_draft', code: 'DRAFT_LIMIT_REACHED' },
        { recordId: '3', kind: 'writing_draft', code: 'VALIDATION_FAILED' },
      ]),
    ).toEqual({ expired: 0, invalid: 0, reports: 0, draftCopies: 1, draftsHeld: 2 });
  });
});
