import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSnapshotResource } from '../../../app/hooks/useSnapshotResource';
import { useSession } from '../../../app/session/sessionStore';
import { withProfileIdentity } from '../application/sessionIdentity';
import { useLogoutFlow } from './useLogoutFlow';
import { createSingleFlight } from '../../../core/ui/logic/singleFlight';
import { CEFR_ORDER, CEFR_TIER } from '../../../core/ui/logic/cefrTier';
import { AVATAR_RETRY_IDLE, avatarShownUri, nextAvatarRetry, type AvatarRetryEvent, type AvatarRetryState, type SavedAvatarPreview } from '../application/avatarRetry';
import {
  FULL_NAME_MAX,
  avatarUploadError,
  changedFields,
  cooldownDaysFor,
  fieldLockedUntil,
  mergeSavedFields,
  profileWithSavedFields,
  type ProfileFormValues,
  type SavedFieldsPreview,
} from '../application/profileUseCases';
import type { AvatarUpload, FieldSaveError, Profile, ProfileField } from '../application/types';

/**
 * Hồ sơ dùng chung giữa 28 và 43 (cùng khoá ảnh chụp). Hồ sơ vừa tải từ server (không phải ảnh chụp cũ có URL ảnh có thể đã hết
 * hạn) thì cập nhật tên, username và ảnh đại diện của tài khoản trong phiên, để Trang chủ hiện đúng mà không gọi lại `/me`.
 */
function useProfileResource() {
  const { profile } = useUseCases();
  const res = useSnapshotResource('profile', profile.snapshots, profile.getProfile);
  const fresh = res.data && !res.loading && !res.stale && res.error === null ? res.data : null;
  useEffect(() => {
    const me = useSession.getState().me;
    if (!fresh || !me) return;
    const next = withProfileIdentity(me, fresh);
    if (next !== me) useSession.setState({ me: next });
  }, [fresh]);
  return res;
}

/** ViewModel 28 Hồ sơ của mình (UC-04 Profile.View.Own). Mọi số do server tính. */
export function useProfileViewModel() {
  const res = useProfileResource();
  const p = res.data;
  // Hộp đăng xuất (50, BR-13) dùng chung với Cài đặt.
  const logout = useLogoutFlow(res.online);
  const status: 'loading' | 'ready' | 'offline' | 'network' | 'unknown' = p
    ? 'ready'
    : res.loading
      ? 'loading'
      : (res.error ?? 'unknown');
  return {
    status,
    online: res.online,
    stale: res.stale,
    retry: res.refresh,
    profile: p,
    tier: p ? CEFR_TIER[p.cefrLevel] : 1,
    /** Thang 6 bậc: đã qua / đang ở / chưa tới. */
    ladder: CEFR_ORDER.map((level) => {
      const i = CEFR_ORDER.indexOf(level);
      const cur = p ? CEFR_ORDER.indexOf(p.cefrLevel) : 0;
      return { level, tier: CEFR_TIER[level], state: i < cur ? 'achieved' : i === cur ? 'current' : 'locked' } as const;
    }),
    logout,
  };
}

export type { AvatarError } from '../application/avatarRetry';

/** ViewModel 43 Sửa hồ sơ (UC-04, BR-32, Profile.Edit.*). */
export function useEditProfileViewModel() {
  const { profile: uc, imagePicker } = useUseCases();
  const res = useProfileResource();
  const p = res.data;
  // Tên/ID vừa lưu: so ô nhập và tính khoá theo giá trị này tới khi có hồ sơ mới, kể cả khi đọc lại hồ sơ bị lỗi.
  const [savedFields, setSavedFields] = useState<SavedFieldsPreview | null>(null);
  const ep = profileWithSavedFields(p, savedFields);
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(useCallback(() => setNow(Date.now()), []));

  const schema = useMemo(
    () =>
      z.object({
        fullName: z.string().trim().min(1, 'required').max(FULL_NAME_MAX, 'nameTooLong'),
        username: z
          .string()
          .trim()
          .max(p?.usernameMaxLength ?? 30, 'usernameTooLong')
          // Đã có username thì không được xoá trống; chưa có thì để trống = chưa đặt.
          .refine((v) => v.length > 0 || !ep?.username, 'required'),
      }),
    [p?.usernameMaxLength, ep?.username],
  );
  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(schema),
    defaultValues: { fullName: p?.fullName ?? '', username: p?.username ?? '' },
  });
  // Nạp giá trị khi hồ sơ tới (lần đầu hoặc sau khi lưu), không đè khi người dùng đang sửa.
  const loadedKey = p ? `${p.fullName}|${p.username ?? ''}` : null;
  useEffect(() => {
    if (p && !form.formState.isDirty) form.reset({ fullName: p.fullName, username: p.username ?? '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedKey]);

  const values = useWatch({ control: form.control }) as ProfileFormValues;
  const changes = ep ? changedFields(ep, { fullName: values.fullName ?? '', username: values.username ?? '' }) : {};
  const lockedUntil = (field: ProfileField) => (ep ? fieldLockedUntil(ep, field, now) : null);

  const [confirm, setConfirm] = useState<{ field: ProfileField; days: number }[] | null>(null);
  const [saveErrors, setSaveErrors] = useState<Partial<Record<ProfileField, FieldSaveError>>>({});
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ nonce: number } | null>(null);
  // Ảnh chờ lưu và câu lỗi ảnh đổi cùng nhau qua `nextAvatarRetry` (application/avatarRetry.ts). Chọn ảnh chỉ xem
  // trước; ảnh được tải lên khi bấm "Lưu thay đổi" (GAP-144).
  const [avatar, setAvatar] = useState<AvatarRetryState<AvatarUpload>>(AVATAR_RETRY_IDLE);
  const onAvatar = (event: AvatarRetryEvent<AvatarUpload>) => setAvatar((s) => nextAvatarRetry(s, event));
  const [preparing, setPreparing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [singleFlight] = useState(createSingleFlight);
  const pendingAvatar = avatar.file;
  // Ảnh vừa lưu: hiện tới khi có hồ sơ mới, kể cả khi đọc lại hồ sơ sau khi lưu bị lỗi (xem `avatarShownUri`).
  const [savedAvatar, setSavedAvatar] = useState<SavedAvatarPreview<Profile> | null>(null);
  const dirty = Object.keys(changes).length > 0 || pendingAvatar !== null;

  const askSave = form.handleSubmit(() => {
    if (!ep || !dirty) return;
    setSaveErrors({});
    const waits = cooldownDaysFor(ep, changes);
    // Chỉ đổi ảnh thì không có ngày chờ để xác nhận: lưu luôn.
    if (waits.length === 0) return doSave();
    setConfirm(waits);
    return undefined;
  });

  const doSave = async () => {
    if (!p) return;
    setConfirm(null);
    setSaving(true);
    setUploading(pendingAvatar !== null);
    try {
      const r = await uc.save(changes, pendingAvatar);
      setUploading(false);
      setSaveErrors(r.errors);
      if (r.avatar && !r.avatar.ok) onAvatar({ type: 'sendFailed', error: r.avatar.error, retryable: r.avatar.retryable });
      if (r.saved.length > 0 || r.avatar?.ok) {
        const savedValues: Partial<ProfileFormValues> = {};
        if (r.saved.includes('fullName')) savedValues.fullName = changes.fullName;
        if (r.saved.includes('username')) savedValues.username = changes.username;
        if (r.saved.length > 0) setSavedFields((prev) => mergeSavedFields(prev, { profile: p, values: savedValues, savedAt: Date.now() }));
        await res.refresh();
        // Bỏ ảnh chờ lưu sau khi làm mới hồ sơ, để khung ảnh không hiện lại ảnh cũ trong lúc tải. Làm mới lỗi thì màn vẫn
        // giữ hồ sơ `p` lúc bấm Lưu: ảnh vừa lưu tiếp tục hiện tới khi hồ sơ mới về.
        if (r.avatar?.ok && pendingAvatar) {
          setSavedAvatar({ uri: pendingAvatar.uri, profile: p });
          onAvatar({ type: 'sent' });
        }
        // Trường đã lưu nhận giá trị server trả; đọc lại hồ sơ lỗi thì tạm giữ giá trị vừa gửi (hồ sơ về sau sẽ điền lại).
        // Trường lỗi hoặc không đổi giữ nội dung đang có trong ô.
        const next = r.profile;
        form.reset({
          fullName: r.saved.includes('fullName') ? (next?.fullName ?? changes.fullName ?? values.fullName) : values.fullName,
          username: r.saved.includes('username') ? (next ? (next.username ?? '') : (changes.username ?? values.username)) : values.username,
        });
        setNow(Date.now());
        setToast((t) => ({ nonce: (t?.nonce ?? 0) + 1 }));
      }
    } finally {
      setUploading(false);
      setSaving(false);
    }
  };

  const pickAvatar = (source: 'library' | 'camera') =>
    singleFlight(async () => {
      const picked = await imagePicker.pick(source);
      if (picked.status === 'denied') return onAvatar({ type: 'denied' });
      if (picked.status !== 'picked') return onAvatar({ type: 'cancelled' });
      setPreparing(true);
      try {
        const checked = await uc.prepareAvatar(picked.image);
        onAvatar(checked.ok ? { type: 'picked', file: checked.file } : { type: 'localFailed', reason: checked.reason });
      } catch (e) {
        onAvatar({ type: 'localFailed', reason: avatarUploadError(e) });
      } finally {
        setPreparing(false);
      }
      return undefined;
    });

  return {
    status: p ? ('ready' as const) : res.loading ? ('loading' as const) : (res.error ?? ('unknown' as const)),
    online: res.online,
    retry: res.refresh,
    now,
    /** Hồ sơ đã gộp tên/ID vừa lưu khi chưa tải được hồ sơ mới. */
    profile: ep,
    control: form.control,
    fullNameLockedUntil: lockedUntil('fullName'),
    usernameLockedUntil: lockedUntil('username'),
    saveErrors,
    clearSaveError: (field: ProfileField) => setSaveErrors((e) => (e[field] ? { ...e, [field]: undefined } : e)),
    dirty,
    canSave: res.online && !saving && !preparing && dirty,
    saving,
    save: () => singleFlight(() => askSave()),
    confirm,
    cancelConfirm: () => setConfirm(null),
    confirmSave: () => void doSave(),
    uploading,
    preparing,
    /** Ảnh vừa chọn, chưa lưu: màn hiện ảnh này thay ảnh trên server. */
    pendingAvatarUri: pendingAvatar?.uri ?? null,
    /** Ảnh ở khung ảnh: ảnh chờ lưu, ảnh vừa lưu (khi chưa có hồ sơ mới) hoặc ảnh trên server. */
    avatarUri: avatarShownUri({ pendingUri: pendingAvatar?.uri ?? null, saved: savedAvatar, profile: p, serverUrl: p?.avatarUrl ?? null }),
    avatarError: avatar.error,
    clearAvatarError: () => onAvatar({ type: 'dismissed' }),
    pickAvatar,
    toast,
    clearToast: () => setToast(null),
  };
}
