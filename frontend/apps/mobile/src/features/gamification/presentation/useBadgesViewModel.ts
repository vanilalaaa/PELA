import { useCallback, useEffect, useMemo, useState } from 'react';
import { useUseCases } from '../../../app/UseCasesContext';
import { useRefreshOnFocus } from '../../../app/hooks/useRefreshOnFocus';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { applyPins, groupBadges, pinSaveFailure, pinnedIds, togglePin } from '../application/badgeRules';
import type { Badge } from '../application/types';

export type BadgesToast = { kind: 'saved' } | { kind: 'max' } | { kind: 'saveFailed' } | { kind: 'notEarned' };

/** ViewModel 32 Huy hiệu (UC-13, BR-22): ghim tối đa 3, lưu ngay, lỗi thì hoàn tác. */
export function useBadgesViewModel() {
  const { gamification, profile } = useUseCases();
  const online = useOnlineStatus();
  const [badges, setBadges] = useState<Badge[] | null>(null);
  const [error, setError] = useState<'offline' | 'unknown' | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ value: BadgesToast; nonce: number } | null>(null);
  const show = (value: BadgesToast) => setToast((t) => ({ value, nonce: (t?.nonce ?? 0) + 1 }));

  // Đã có huy hiệu thì tải lại vẫn hiện danh sách đang có (trạng thái `ready` theo `badges`), kể cả khi lỗi.
  const load = useCallback(async (): Promise<boolean> => {
    setError(null);
    try {
      setBadges(await gamification.getBadges());
      return true;
    } catch (e) {
      setError((e as { status?: number } | null)?.status === 0 ? 'offline' : 'unknown');
      return false;
    }
  }, [gamification]);
  const { refresh } = useRefreshOnFocus(load);
  useEffect(() => {
    if (online && error) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  const groups = useMemo(() => (badges ? groupBadges(badges) : []), [badges]);
  const active = groups.find((g) => g.category === category) ?? groups[0] ?? null;
  const pinned = useMemo(() => (badges ? badges.filter((b) => b.isDisplayed) : []), [badges]);

  const commit = async (prev: Badge[], ids: string[]) => {
    setBadges(applyPins(prev, ids));
    setSaving(true);
    try {
      setBadges(await gamification.setDisplayedBadges(ids));
      // Hồ sơ đọc lại danh sách ghim lần vào sau (Profile.Badges.Sync).
      await profile.snapshots.clear().catch(() => undefined);
      show({ kind: 'saved' });
    } catch (e) {
      setBadges(prev);
      show({ kind: pinSaveFailure(e) });
    } finally {
      setSaving(false);
    }
  };

  return {
    status: badges ? ('ready' as const) : error ? (online ? ('unknown' as const) : ('offline' as const)) : ('loading' as const),
    online,
    retry: refresh,
    groups,
    active,
    selectCategory: setCategory,
    pinned,
    canPin: online && !saving,
    toggle: (badgeId: string) => {
      if (!badges || !online || saving) return;
      const r = togglePin(badges, badgeId);
      if (!r.ok) {
        if (r.reason === 'max') show({ kind: 'max' });
        return;
      }
      void commit(badges, r.ids);
    },
    unpinAll: () => {
      if (!badges || !online || saving || pinnedIds(badges).length === 0) return;
      void commit(badges, []);
    },
    toast,
    clearToast: () => setToast(null),
  };
}
