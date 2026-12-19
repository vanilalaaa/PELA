/** Chờ lưu nháp tối đa bao lâu khi rời màn Soạn bài, để nút quay lại không bị treo (lưu chậm vẫn chạy tiếp ở nền). */
export const LEAVE_SAVE_TIMEOUT_MS = 500;

export type LeaveSaveResult = 'saved' | 'failed' | 'timeout';

/**
 * Lưu nháp khi rời màn, có thời hạn: `save` trả `true` khi lưu được. Lỗi hoặc quá hạn thì báo để màn vẫn rời đi và
 * nhắc người học là nháp chưa lưu.
 */
export async function saveWithin(
  save: () => Promise<boolean>,
  ms: number = LEAVE_SAVE_TIMEOUT_MS,
  wait: (ms: number) => Promise<void> = (t) => new Promise((resolve) => setTimeout(resolve, t)),
): Promise<LeaveSaveResult> {
  const saving = save().then(
    (ok): LeaveSaveResult => (ok ? 'saved' : 'failed'),
    (): LeaveSaveResult => 'failed',
  );
  return Promise.race([saving, wait(ms).then((): LeaveSaveResult => 'timeout')]);
}
