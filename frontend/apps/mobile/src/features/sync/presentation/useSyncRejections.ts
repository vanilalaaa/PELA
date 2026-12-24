import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSession } from '../../../app/session/sessionStore';
import { summarizeRejections, type SyncRejection } from '../application/syncRejections';

/**
 * Báo người học các bản ghi offline server từ chối hẳn (UC-14, BR-13): đọc lại sau mỗi lần đồng bộ; thông báo chỉ bị bỏ khi đã
 * hiện xong (`onHide`), nên tắt app giữa chừng thì lần mở sau vẫn báo.
 */
export function useSyncRejections() {
  const { t } = useTranslation();
  const { sync } = useUseCases();
  const userId = useSession((s) => (s.status === 'signedIn' ? (s.me?.userId ?? null) : null));
  const [shown, setShown] = useState<SyncRejection[]>([]);
  const [nonce, setNonce] = useState(0);
  const showing = useRef(false);

  const load = useCallback(async () => {
    if (!userId || showing.current) return;
    const list = await sync.rejections.list(userId).catch(() => []);
    if (list.length === 0) return;
    showing.current = true;
    setShown(list);
    setNonce((n) => n + 1);
  }, [sync, userId]);

  useEffect(() => {
    void load();
    return sync.worker.subscribe((status) => {
      if (!status.running) void load();
    });
  }, [sync, load]);

  const onHide = useCallback(() => {
    const ids = shown.map((r) => r.recordId);
    showing.current = false;
    setShown([]);
    if (userId && ids.length > 0) void sync.rejections.dismiss(userId, ids).catch(() => undefined);
  }, [shown, sync, userId]);

  const s = summarizeRejections(shown);
  const parts = [
    s.expired > 0 ? t('sync.rejected.expired', { count: s.expired }) : null,
    s.invalid > 0 ? t('sync.rejected.invalid', { count: s.invalid }) : null,
    s.reports > 0 ? t('sync.rejected.report', { count: s.reports }) : null,
    s.draftCopies > 0 ? t('sync.rejected.draftCopy', { count: s.draftCopies }) : null,
    s.draftsHeld > 0 ? t('sync.rejected.draftHeld', { count: s.draftsHeld }) : null,
  ].filter((p): p is string => p !== null);
  return { message: parts.length > 0 ? parts.join(' ') : null, nonce, onHide };
}
