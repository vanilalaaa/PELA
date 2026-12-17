import { useCallback, useEffect, useState } from 'react';
import { resolveHubTab } from '../application';
import type { HubTab } from '../application';

/** Tab người học chọn lần trước, giữ trong phiên chạy app (rời Luyện viết rồi vào lại vẫn mở đúng tab). */
let remembered: HubTab | null = null;

/**
 * Tab đang chọn của Luyện viết. `requested`: tab màn trước yêu cầu qua tham số điều hướng (popTo WritingHub kèm `tab`);
 * màn gọi `onApplied` để xoá tham số sau khi đã áp, lần yêu cầu sau (kể cả cùng tab) vẫn được nhận.
 */
export function useWritingHubTab(requested: HubTab | undefined, onApplied: () => void) {
  const [tab, setTabState] = useState<HubTab>(() => resolveHubTab(requested, remembered));

  const setTab = useCallback((next: HubTab) => {
    remembered = next;
    setTabState(next);
  }, []);

  useEffect(() => {
    if (!requested) return;
    setTab(requested);
    onApplied();
  }, [requested, setTab, onApplied]);

  return { tab, setTab };
}
