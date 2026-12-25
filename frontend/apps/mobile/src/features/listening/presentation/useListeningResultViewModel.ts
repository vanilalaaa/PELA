import { useCallback, useEffect, useState } from 'react';
import { useUseCases } from '../../../app/UseCasesContext';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useSession } from '../../../app/session/sessionStore';
import type { ListeningResult } from '../application';

/**
 * ViewModel kết quả bài nghe (UC-11). Bài đã nộp offline (`initial` null) chờ đồng bộ: nhận kết quả khi
 * `listening.onSynced` báo về cùng `sessionId`, hoặc khi người học bấm Thử gửi lại. Sao luôn do server tính (BR-23).
 */
export function useListeningResultViewModel(sessionId: string, initial: ListeningResult | null) {
  const { listening, sync } = useUseCases();
  const userId = useSession((s) => s.me?.userId ?? null);
  const online = useOnlineStatus();
  const [result, setResult] = useState<ListeningResult | null>(initial);
  const [syncing, setSyncing] = useState(false);
  const [syncFailed, setSyncFailed] = useState(false);
  const [showVi, setShowVi] = useState(false);

  useEffect(() => listening.onSynced((id, r) => id === sessionId && setResult(r)), [listening, sessionId]);

  // Đã đồng bộ trước khi mở màn (nền gửi xong): lấy kết quả đã lưu.
  useEffect(() => {
    if (result || !userId) return;
    void listening.result(userId, sessionId).then((r) => r && setResult(r));
  }, [listening, userId, sessionId, result]);

  const retrySync = useCallback(async () => {
    if (!userId) return;
    setSyncing(true);
    setSyncFailed(false);
    try {
      await sync.worker.request('manual');
      const r = await listening.result(userId, sessionId);
      if (r) setResult(r);
      else setSyncFailed(true);
    } catch {
      setSyncFailed(true);
    } finally {
      setSyncing(false);
    }
  }, [listening, userId, sessionId]);

  return { result, online, syncing, syncFailed, retrySync, showVi, toggleVi: () => setShowVi((v) => !v) };
}
