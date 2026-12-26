import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSnapshotResource } from '../../../app/hooks/useSnapshotResource';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useRefreshOnFocus } from '../../../app/hooks/useRefreshOnFocus';
import { markDataChanged } from '../../../core/application/autoRefresh';
import { affectsFriends } from '../../settings/application/push';
import type { FriendsSnapshot } from '../application/socialUseCases';
import {
  mapSocialError,
  needsRefresh,
  relationAction,
  searchQueryValid,
  validateReport,
  withAccepted,
  withoutFriend,
  withoutRequest,
  type SocialError,
} from '../application/socialRules';
import type { PublicProfile, ReportReason, UserCard } from '../application/types';

/** Thông điệp toast dạng khoá i18n + tham số; màn dịch (VM không phụ thuộc i18n). */
export type ToastKey =
  | { key: 'accepted' | 'nowFriends'; name: string }
  | { key: 'rejected' | 'sent' | 'removed' | 'cancelled' }
  | { key: 'error'; error: SocialError };

function useToastState() {
  const [toast, setToast] = useState<(ToastKey & { nonce: number; tone: 'success' | 'warn' }) | null>(null);
  const show = (t: ToastKey) =>
    setToast((prev) => ({ ...t, tone: t.key === 'error' ? 'warn' : 'success', nonce: (prev?.nonce ?? 0) + 1 }));
  return { toast, show, clear: () => setToast(null) };
}

type Tab = 'friends' | 'requests';

/**
 * ViewModel 34 / 34b Bạn bè (UC-05). Danh sách + lời mời có ảnh chụp offline; tìm kiếm cần mạng (debounce 300 ms,
 * từ 2 ký tự). Thao tác ghi cập nhật lạc quan, lỗi thì hoàn tác. Chỉ thực hiện khi có mạng.
 */
export function useFriendsViewModel(initialTab: Tab = 'friends') {
  const { social, profile, push } = useUseCases();
  const online = useOnlineStatus();
  const res = useSnapshotResource('friends', social.snapshots, social.loadFriends);
  // Đang mở màn mà có lời mời hoặc chấp nhận kết bạn đến: tải lại ngay (app đang mở nên không có lần focus hay về từ nền nào).
  const refreshFriends = res.refresh;
  useFocusEffect(
    useCallback(
      () =>
        push.onInboxPush((message) => {
          if (affectsFriends(message)) void refreshFriends();
        }),
      [push, refreshFriends],
    ),
  );
  const [tab, setTab] = useState<Tab>(initialTab);
  const [initial, setInitial] = useState(initialTab);
  if (initial !== initialTab) {
    setInitial(initialTab);
    setTab(initialTab);
  }
  const { toast, show, clear } = useToastState();

  // Bản cập nhật lạc quan gắn với dữ liệu server lúc cập nhật; có dữ liệu mới thì bỏ bản này.
  const [local, setLocalState] = useState<{ base: FriendsSnapshot | null; value: FriendsSnapshot } | null>(null);
  const setLocal = (value: FriendsSnapshot | null) => setLocalState(value ? { base: res.data, value } : null);
  const data = local && local.base === res.data ? local.value : res.data;
  const [busy, setBusy] = useState(false);

  // ---- Tìm kiếm ----
  const [query, setQuery] = useState('');
  type Found = { query: string; status: 'ready' | 'error'; items: UserCard[] };
  const [found, setFound] = useState<Found | null>(null);
  const seq = useRef(0);
  const searching = searchQueryValid(query);
  const active = searching && online;
  useEffect(() => {
    const id = ++seq.current;
    if (!active) return undefined;
    const timer = setTimeout(() => {
      social
        .searchUsers(query)
        .then((items) => id === seq.current && setFound({ query, status: 'ready', items }))
        .catch(() => id === seq.current && setFound({ query, status: 'error', items: [] }));
    }, 300);
    return () => clearTimeout(timer);
  }, [query, active, social]);
  const results: { status: 'idle' | 'loading' | 'ready' | 'error'; items: UserCard[] } = !active
    ? { status: 'idle', items: [] }
    : found && found.query === query
      ? found
      : { status: 'loading', items: [] };

  const patchResult = (userId: string, patch: Partial<UserCard>) =>
    setFound((f) => (f ? { ...f, items: f.items.map((u) => (u.userId === userId ? { ...u, ...patch } : u)) } : f));

  /** Sau mỗi thao tác ghi: làm mới danh sách + xoá ảnh chụp hồ sơ (số bạn / lời mời ở 28). */
  const afterWrite = async () => {
    await profile.snapshots.clear().catch(() => undefined);
    await res.refresh();
  };

  const run = async (action: () => Promise<void>, optimistic: (() => void) | null, rollback: (() => void) | null, success: ToastKey) => {
    if (!online || busy) return;
    setBusy(true);
    optimistic?.();
    try {
      await action();
      show(success);
      await afterWrite();
    } catch (e) {
      rollback?.();
      const kind = mapSocialError(e);
      show({ key: 'error', error: kind });
      if (needsRefresh(kind)) await afterWrite();
    } finally {
      setBusy(false);
    }
  };

  const respond = (requestId: string, accept: boolean) => {
    if (!data) return;
    const prev = data;
    const req = data.requests.incoming.find((r) => r.requestId === requestId);
    void run(
      () => social.respondRequest(requestId, accept),
      () =>
        setLocal({
          friends: accept ? withAccepted(data.friends, data.requests, requestId) : data.friends,
          requests: withoutRequest(data.requests, requestId),
        }),
      () => setLocal(prev),
      accept ? { key: 'accepted', name: req?.user.fullName ?? '' } : { key: 'rejected' },
    );
    if (req) patchResult(req.user.userId, accept ? { relation: 'friend', requestId: null } : { relation: 'none', requestId: null });
  };

  const cancelRequest = (requestId: string, userId?: string) => {
    if (!data) return;
    const prev = data;
    void run(
      () => social.cancelRequest(requestId),
      () => setLocal({ friends: data.friends, requests: withoutRequest(data.requests, requestId) }),
      () => setLocal(prev),
      { key: 'cancelled' },
    );
    if (userId) patchResult(userId, { relation: 'none', requestId: null });
  };

  const removeFriend = (userId: string) => {
    if (!data) return;
    const prev = data;
    void run(
      () => social.removeFriend(userId),
      () => setLocal({ friends: withoutFriend(data.friends, userId), requests: data.requests }),
      () => setLocal(prev),
      { key: 'removed' },
    );
    patchResult(userId, { relation: 'none', requestId: null });
  };

  /** Kết bạn từ kết quả tìm kiếm; người kia đã gửi cho mình thì server coi là chấp nhận. */
  const sendRequest = (card: UserCard) => {
    if (!online || busy) return;
    setBusy(true);
    social
      .sendRequest(card.userId)
      .then(async (r) => {
        patchResult(card.userId, { relation: r.relation, requestId: r.requestId });
        show(r.relation === 'friend' ? { key: 'nowFriends', name: card.fullName } : { key: 'sent' });
        await afterWrite();
      })
      .catch(async (e) => {
        const kind = mapSocialError(e);
        show({ key: 'error', error: kind });
        if (needsRefresh(kind)) await afterWrite();
      })
      .finally(() => setBusy(false));
  };

  /** Hành động theo quan hệ ở kết quả tìm kiếm. */
  const act = (card: UserCard) => {
    switch (relationAction(card.relation)) {
      case 'add':
        return sendRequest(card);
      case 'accept':
        return card.requestId ? respond(card.requestId, true) : undefined;
      case 'cancel':
        return card.requestId ? cancelRequest(card.requestId, card.userId) : undefined;
      default:
        return undefined;
    }
  };

  const status: 'loading' | 'ready' | 'offline' | 'network' | 'unknown' = data
    ? 'ready'
    : res.loading
      ? 'loading'
      : (res.error ?? 'unknown');

  return {
    status,
    online,
    stale: res.stale,
    refresh: res.refresh,
    friends: data?.friends ?? [],
    incoming: data?.requests.incoming ?? [],
    outgoing: data?.requests.outgoing ?? [],
    tab,
    setTab,
    query,
    setQuery,
    searching,
    results,
    busy,
    canWrite: online && !busy,
    respond,
    cancelRequest,
    removeFriend,
    act,
    toast,
    clearToast: clear,
  };
}

export type ProfileStatus = 'loading' | 'ready' | 'notFound' | 'offline' | 'error';

/** ViewModel 29 Hồ sơ người khác (Profile.View.Public) + nút theo quan hệ, chặn (BR-31). */
export function useUserProfileViewModel(userId: string) {
  const { social, profile: myProfile } = useUseCases();
  const online = useOnlineStatus();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [status, setStatus] = useState<ProfileStatus>('loading');
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const { toast, show, clear } = useToastState();

  const load = useCallback(async (): Promise<boolean> => {
    try {
      setProfile(await social.getPublicProfile(userId));
      setStatus('ready');
      return true;
    } catch (e) {
      const kind = mapSocialError(e);
      // Không còn xem được (bị chặn, tài khoản xóa) thì báo; lỗi mạng khi đã có hồ sơ thì giữ hồ sơ đang hiện.
      if (kind === 'notFound') setStatus('notFound');
      else setStatus((s) => (s === 'ready' ? 'ready' : kind === 'offline' ? 'offline' : 'error'));
      return false;
    }
  }, [social, userId]);
  const { refresh } = useRefreshOnFocus(load);
  useEffect(() => {
    if (online && (status === 'offline' || status === 'error')) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  const write = async (action: () => Promise<void>, next: Partial<PublicProfile> | null, success: ToastKey | null) => {
    if (!online || busy || !profile) return;
    setBusy(true);
    try {
      await action();
      if (next) setProfile({ ...profile, ...next });
      if (success) show(success);
      markDataChanged();
      await myProfile.snapshots.clear().catch(() => undefined);
      await social.snapshots.clear().catch(() => undefined);
    } catch (e) {
      const kind = mapSocialError(e);
      show({ key: 'error', error: kind });
      if (needsRefresh(kind)) void load();
    } finally {
      setBusy(false);
    }
  };

  return {
    status,
    online,
    profile,
    busy,
    canWrite: online && !busy,
    blocked,
    retry: refresh,
    toast,
    clearToast: clear,
    add: () => {
      if (!profile) return;
      void (async () => {
        if (!online || busy) return;
        setBusy(true);
        try {
          const r = await social.sendRequest(profile.userId);
          setProfile({ ...profile, relation: r.relation, requestId: r.requestId });
          show(r.relation === 'friend' ? { key: 'nowFriends', name: profile.fullName } : { key: 'sent' });
          markDataChanged();
          await myProfile.snapshots.clear().catch(() => undefined);
          await social.snapshots.clear().catch(() => undefined);
        } catch (e) {
          const kind = mapSocialError(e);
          show({ key: 'error', error: kind });
          if (needsRefresh(kind)) void load();
        } finally {
          setBusy(false);
        }
      })();
    },
    cancel: () => {
      if (profile?.requestId) void write(() => social.cancelRequest(profile.requestId as string), { relation: 'none', requestId: null }, { key: 'cancelled' });
    },
    accept: () => {
      if (profile?.requestId)
        void write(() => social.respondRequest(profile.requestId as string, true), { relation: 'friend', requestId: null }, { key: 'accepted', name: profile.fullName });
    },
    removeFriend: () => {
      if (profile) void write(() => social.removeFriend(profile.userId), { relation: 'none', requestId: null }, { key: 'removed' });
    },
    block: async () => {
      if (!online || busy || !profile) return;
      setBusy(true);
      try {
        await social.block(profile.userId);
        markDataChanged();
        await myProfile.snapshots.clear().catch(() => undefined);
        await social.snapshots.clear().catch(() => undefined);
        setBlocked(true);
      } catch (e) {
        show({ key: 'error', error: mapSocialError(e) });
      } finally {
        setBusy(false);
      }
    },
  };
}

export type ReportError = 'noteRequired' | 'noteTooLong' | 'pending' | 'offline' | 'unknown';

/** ViewModel 30 Báo cáo (UC-26): 5 lý do, "Khác" bắt buộc ghi chú ≤ 200 ký tự; báo cáo cũ còn mở → thông báo. */
export function useReportViewModel(targetId: string, onDone: () => void) {
  const { social } = useUseCases();
  const online = useOnlineStatus();
  const [reportId] = useState(() => social.newReportId());
  const [reason, setReasonState] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<ReportError | null>(null);
  const [noteTouched, setNoteTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const check = reason ? validateReport(reason, note) : null;
  const noteError: 'noteRequired' | 'noteTooLong' | null = reason === 'other' && check && !check.ok && (noteTouched || check.error === 'noteTooLong') ? check.error : null;

  return {
    online,
    reason,
    setReason: (r: ReportReason) => {
      setReasonState(r);
      setError(null);
    },
    note,
    setNote: (v: string) => {
      setNote(v);
      setError(null);
    },
    noteError,
    touchNote: () => setNoteTouched(true),
    error,
    submitting,
    canSubmit: online && !submitting && reason !== null && (check?.ok ?? false),
    submit: async () => {
      if (!reason || !check?.ok || submitting) return;
      setSubmitting(true);
      setError(null);
      try {
        await social.report({ reportId, targetId, reason, note: check.note });
        onDone();
      } catch (e) {
        const kind = mapSocialError(e);
        setError(kind === 'reportPending' ? 'pending' : kind === 'offline' ? 'offline' : kind === 'invalid' ? 'noteRequired' : 'unknown');
      } finally {
        setSubmitting(false);
      }
    },
  };
}

/** ViewModel 42c Danh sách chặn (UC-26): bỏ chặn không khôi phục kết bạn. */
export function useBlockedViewModel() {
  const { social, profile } = useUseCases();
  const online = useOnlineStatus();
  const [items, setItems] = useState<UserCard[] | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'offline' | 'unknown'>('loading');
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ name: string; nonce: number } | null>(null);
  const [error, setError] = useState<SocialError | null>(null);

  const load = useCallback(async (): Promise<boolean> => {
    try {
      setItems(await social.listBlocked());
      setStatus('ready');
      return true;
    } catch (e) {
      // Đã có danh sách thì tải lại lỗi vẫn giữ danh sách đang hiện.
      setStatus((s) => (s === 'ready' ? 'ready' : mapSocialError(e) === 'offline' ? 'offline' : 'unknown'));
      return false;
    }
  }, [social]);
  const { refresh: refreshBlocked } = useRefreshOnFocus(load);
  useEffect(() => {
    if (online && status !== 'ready' && status !== 'loading') void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online]);

  return {
    status,
    online,
    items: items ?? [],
    busy,
    error,
    retry: refreshBlocked,
    toast,
    clearToast: () => setToast(null),
    unblock: async (card: UserCard) => {
      if (!online || busy) return;
      setBusy(true);
      setError(null);
      try {
        await social.unblock(card.userId);
        setItems((xs) => (xs ?? []).filter((x) => x.userId !== card.userId));
        setToast((t) => ({ name: card.fullName, nonce: (t?.nonce ?? 0) + 1 }));
        await Promise.all([social.snapshots.clear(), profile.snapshots.clear()]).catch(() => undefined);
      } catch (e) {
        setError(mapSocialError(e));
      } finally {
        setBusy(false);
      }
    },
  };
}
