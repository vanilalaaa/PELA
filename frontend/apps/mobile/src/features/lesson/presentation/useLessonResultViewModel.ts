import { useEffect, useState } from 'react';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSession } from '../../../app/session/sessionStore';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import type { LessonResult } from '../application/types';

/**
 * ViewModel 24 Kết quả: đọc kết quả server của phiên (đã nộp ở màn học). Chưa có (offline / nộp lỗi) thì hiện sao
 * tạm tính; có mạng trở lại thì gửi lại outbox rồi đọc lại (BR-13, BR-23).
 */
export function useLessonResultViewModel(sessionId: string) {
  const { lesson, sync } = useUseCases();
  const userId = useSession((s) => s.me?.userId ?? null);
  const online = useOnlineStatus();
  const [server, setServer] = useState<LessonResult | null>(null);
  const [checked, setChecked] = useState(false);
  const [expired, setExpired] = useState(false);
  const [rejected, setRejected] = useState(false);

  useEffect(() => lesson.onExpired((id) => id === sessionId && setExpired(true)), [lesson, sessionId]);
  useEffect(() => lesson.onRejected((id) => id === sessionId && setRejected(true)), [lesson, sessionId]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    (async () => {
      if (await lesson.isRejected(userId, sessionId)) setRejected(true);
      let r = await lesson.result(userId, sessionId);
      if (!r && online) {
        await sync.worker.request('manual');
        r = await lesson.result(userId, sessionId);
      }
      if (!active) return;
      setServer(r);
      setChecked(true);
    })();
    return () => {
      active = false;
    };
  }, [lesson, userId, sessionId, online]);

  return { server, syncing: checked && !server && !expired && !rejected, expired, rejected, online };
}
