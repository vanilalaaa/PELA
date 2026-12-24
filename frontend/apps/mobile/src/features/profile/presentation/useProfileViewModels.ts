import { useCallback, useEffect, useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useUseCases } from '../../../app/UseCasesContext';
import { useSnapshotResource } from '../../../app/hooks/useSnapshotResource';
import { useLogoutFlow } from './useLogoutFlow';
import { createSingleFlight } from '../../../core/ui/logic/singleFlight';
import { CEFR_ORDER, CEFR_TIER } from '../../../core/ui/logic/cefrTier';
import { AVATAR_RETRY_IDLE, nextAvatarRetry, type AvatarRetryEvent, type AvatarRetryState } from '../application/avatarRetry';
import { FULL_NAME_MAX, avatarUploadError, canRetryAvatar, changedFields, cooldownDaysFor, fieldLockedUntil, type ProfileFormValues } from '../application/profileUseCases';
import type { AvatarUpload, FieldSaveError, Profile, ProfileField } from '../application/types';

/** Hồ sơ dùng chung giữa 28 và 43 (cùng khoá ảnh chụp). */
function useProfileResource() {
  const { profile } = useUseCases();
  return useSnapshotResource('profile', profile.snapshots, profile.getProfile);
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
          .refine((v) => v.length > 0 || !p?.username, 'required'),
      }),
    [p?.usernameMaxLength, p?.username],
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
  const changes = p ? changedFields(p, { fullName: values.fullName ?? '', username: values.username ?? '' }) : {};
  const lockedUntil = (field: ProfileField) => (p ? fieldLockedUntil(p, field, now) : null);

  const [confirm, setConfirm] = useState<{ field: ProfileField; days: number }[] | null>(null);
  const [saveErrors, setSaveErrors] = useState<Partial<Record<ProfileField, FieldSaveError>>>({});
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ nonce: number } | null>(null);
  // Câu lỗi ảnh và ảnh giữ lại cho "Thử lại" đổi cùng nhau qua `nextAvatarRetry` (application/avatarRetry.ts).
  const [avatar, setAvatar] = useState<AvatarRetryState<AvatarUpload>>(AVATAR_RETRY_IDLE);
  const onAvatar = (event: AvatarRetryEvent<AvatarUpload>) => setAvatar((s) => nextAvatarRetry(s, event));
  const [uploading, setUploading] = useState(false);
  const [singleFlight] = useState(createSingleFlight);

  const askSave = form.handleSubmit(() => {
    if (!p || Object.keys(changes).length === 0) return;
    setSaveErrors({});
    setConfirm(cooldownDaysFor(p, changes));
  });

  const doSave = async () => {
    if (!p) return;
    setConfirm(null);
    setSaving(true);
    try {
      const r = await uc.save(changes);
      setSaveErrors(r.errors);
      if (r.saved.length > 0) {
        await res.refresh();
        // Trường đã lưu nhận giá trị mới; trường lỗi giữ nội dung người dùng gõ.
        const next = r.profile as Profile;
        form.reset({
          fullName: r.errors.fullName ? values.fullName : next.fullName,
          username: r.errors.username ? values.username : (next.username ?? ''),
        });
        setNow(Date.now());
        setToast((t) => ({ nonce: (t?.nonce ?? 0) + 1 }));
      }
    } finally {
      setSaving(false);
    }
  };

  const pickAvatar = (source: 'library' | 'camera') =>
    singleFlight(async () => {
      const picked = await imagePicker.pick(source);
      if (picked.status === 'denied') return onAvatar({ type: 'denied' });
      if (picked.status !== 'picked') return onAvatar({ type: 'cancelled' });
      onAvatar({ type: 'picked' });
      setUploading(true);
      try {
        let checked: Awaited<ReturnType<typeof uc.prepareAvatar>>;
        try {
          checked = await uc.prepareAvatar(picked.image);
        } catch (e) {
          return onAvatar({ type: 'localFailed', reason: avatarUploadError(e) });
        }
        if (!checked.ok) return onAvatar({ type: 'localFailed', reason: checked.reason });
        await sendAvatar(checked.file);
      } finally {
        setUploading(false);
      }
      return undefined;
    });

  const sendAvatar = async (file: AvatarUpload) => {
    try {
      await uc.uploadAvatar(file);
    } catch (e) {
      return onAvatar({ type: 'sendFailed', file, error: avatarUploadError(e), retryable: canRetryAvatar(e) });
    }
    onAvatar({ type: 'sent' });
    await res.refresh();
    setToast((t) => ({ nonce: (t?.nonce ?? 0) + 1 }));
  };

  const retryAvatar = () =>
    singleFlight(async () => {
      const file = avatar.file;
      if (!file) return;
      onAvatar({ type: 'retrying' });
      setUploading(true);
      try {
        await sendAvatar(file);
      } finally {
        setUploading(false);
      }
    });

  return {
    status: p ? ('ready' as const) : res.loading ? ('loading' as const) : (res.error ?? ('unknown' as const)),
    online: res.online,
    retry: res.refresh,
    now,
    profile: p,
    control: form.control,
    fullNameLockedUntil: lockedUntil('fullName'),
    usernameLockedUntil: lockedUntil('username'),
    saveErrors,
    clearSaveError: (field: ProfileField) => setSaveErrors((e) => (e[field] ? { ...e, [field]: undefined } : e)),
    dirty: Object.keys(changes).length > 0,
    canSave: res.online && !saving && !uploading && Object.keys(changes).length > 0,
    saving,
    save: () => singleFlight(() => askSave()),
    confirm,
    cancelConfirm: () => setConfirm(null),
    confirmSave: () => void doSave(),
    uploading,
    avatarError: avatar.error,
    clearAvatarError: () => onAvatar({ type: 'dismissed' }),
    canRetryAvatar: avatar.file !== null && !uploading,
    retryAvatar,
    pickAvatar,
    toast,
    clearToast: () => setToast(null),
  };
}
