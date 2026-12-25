import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useUseCases } from '../../../app/UseCasesContext';
import { useOnlineStatus } from '../../../app/hooks/useOnlineStatus';
import { useSnapshotResource } from '../../../app/hooks/useSnapshotResource';
import { useSession } from '../../../app/session/sessionStore';
import { createSingleFlight } from '../../../core/ui/logic/singleFlight';
import { canDelete, countdownSeconds, deletionSummary, mapAccountError, passwordChangeFailure, resendSecondsLeft, sendDeleteOtp, type AccountError } from '../application/accountRules';
import type { PendingEmailChange } from '../application/AccountRepository';
import { learnerOutboxes, prepareLogout, type LogoutCheck } from '../application/logoutFlow';
import {
  changeEmailSchema,
  changePasswordSchema,
  currentPasswordSchema,
  deletePasswordSchema,
  deleteTextSchema,
  type ChangeEmailForm,
  type ChangePasswordForm,
  type CurrentPasswordForm,
  type DeletePasswordForm,
} from './accountForms';

/** Đồng hồ hệ thống (gọi trong handler, không lúc render). */
const nowMs = () => Date.now();

/** Đếm ngược giây đến một mốc (ms); 0 khi chưa đặt hoặc đã qua. Cập nhật mỗi giây khi còn đang đếm. */
export function useSecondsLeft(availableAt: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (availableAt === null || availableAt <= Date.now()) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [availableAt]);
  return countdownSeconds(availableAt, now, Date.now());
}

export type AlertState = { kind: AccountAlert; retryAfterSec?: number | null; lockedUntil?: string | null };
/** Thời gian chờ đi kèm banner "thử quá nhiều lần" (429 giây chờ, 423 thời điểm mở khóa). */
const waitOf = (m: AccountError) => (m.kind === 'tooMany' ? { retryAfterSec: m.retryAfterSec, lockedUntil: m.lockedUntil } : {});

type FieldErrorKind = 'wrongPassword' | 'samePassword' | 'emailTaken' | 'sameEmail' | 'wrongConfirmation' | 'otpExpired' | 'otpResendTooSoon' | 'reauthRequired';
export type AccountAlert = Exclude<AccountError['kind'], FieldErrorKind> | null;
const FIELD_ERRORS: ReadonlySet<AccountError['kind']> = new Set<FieldErrorKind>(['wrongPassword', 'samePassword', 'emailTaken', 'sameEmail', 'wrongConfirmation', 'otpExpired', 'otpResendTooSoon', 'reauthRequired']);
/** Lỗi theo ô hoặc theo mã OTP không có banner riêng: màn không xử lý thì báo lỗi chung. */
const alertKind = (m: AccountError): NonNullable<AccountAlert> => (FIELD_ERRORS.has(m.kind) ? 'unknown' : (m.kind as NonNullable<AccountAlert>));

/**
 * ViewModel 44 Đổi mật khẩu (Profile.Edit.Password): bước 1 kiểm mật khẩu hiện tại, bước 2 đặt mật khẩu mới.
 * Server kiểm lại mật khẩu hiện tại khi đổi; sai ở bước 2 thì quay về bước 1.
 */
export function useChangePasswordViewModel(onChanged: () => void, onForgot: (email: string) => void) {
  const { account, auth } = useUseCases();
  const online = useOnlineStatus();
  const email = useSession((s) => s.me?.email ?? '');
  const [step, setStep] = useState<1 | 2>(1);
  const [current, setCurrent] = useState('');
  const [fieldError, setFieldError] = useState<'wrongPassword' | 'samePassword' | 'reauthExpired' | null>(null);
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [busy, setBusy] = useState(false);
  const [once] = useState(createSingleFlight);

  const form1 = useForm<CurrentPasswordForm>({ resolver: zodResolver(currentPasswordSchema), defaultValues: { currentPassword: '' } });
  const form2 = useForm<ChangePasswordForm>({
    resolver: zodResolver(changePasswordSchema(current)),
    defaultValues: { password: '', confirmPassword: '' },
  });
  const newPassword = useWatch({ control: form2.control, name: 'password' });

  const handle = (e: unknown, onField: (k: 'wrongPassword' | 'samePassword') => void) => {
    const m = mapAccountError(e);
    if (m.kind === 'wrongPassword' || m.kind === 'samePassword') onField(m.kind);
    else setAlert({ kind: alertKind(m), ...waitOf(m) });
  };

  const verify = form1.handleSubmit((v) =>
    once(async () => {
      setAlert(null);
      setFieldError(null);
      setBusy(true);
      try {
        await account.verifyPassword(v.currentPassword);
        setCurrent(v.currentPassword);
        setStep(2);
      } catch (e) {
        handle(e, setFieldError);
      } finally {
        setBusy(false);
      }
    }),
  );

  const submit = form2.handleSubmit((v) =>
    once(async () => {
      setAlert(null);
      setFieldError(null);
      setBusy(true);
      try {
        await account.changePassword({ currentPassword: current, newPassword: v.password });
        onChanged();
      } catch (e) {
        const f = passwordChangeFailure(mapAccountError(e));
        if ('alert' in f) setAlert({ kind: alertKind(f.alert), ...waitOf(f.alert) });
        else {
          // Về bước 1 giữ nguyên mật khẩu mới đã nhập (form2 không bị reset); ô mật khẩu hiện tại nhập lại.
          if (f.step === 1) {
            form1.reset({ currentPassword: '' });
            setStep(1);
          }
          setFieldError(f.field);
        }
      } finally {
        setBusy(false);
      }
    }),
  );

  /** "Quên mật khẩu hiện tại?": gửi mã về email đang đăng nhập rồi sang màn nhập mã (không đăng xuất). */
  const forgot = () =>
    once(async () => {
      if (!online || busy || !email) return;
      setAlert(null);
      setBusy(true);
      try {
        await auth.requestPasswordReset(email);
        onForgot(email);
      } catch (e) {
        handle(e, () => undefined);
      } finally {
        setBusy(false);
      }
    });

  return {
    online,
    email,
    step,
    busy,
    fieldError,
    alert,
    control1: form1.control,
    control2: form2.control,
    newPassword,
    verify: () => void verify(),
    submit: () => void submit(),
    forgot: () => void forgot(),
    /** Chỉnh lại mật khẩu hiện tại (mở khóa bước 1). */
    backToStep1: () => {
      setStep(1);
      setFieldError(null);
      form2.reset({ password: '', confirmPassword: '' });
    },
    clearFieldError: () => setFieldError(null),
    focus1: () => requestAnimationFrame(() => form1.setFocus('currentPassword')),
    focusConfirm: () => requestAnimationFrame(() => form2.setFocus('confirmPassword')),
  };
}

/** ViewModel 45 / 45b Đổi email (Profile.Edit.Email): email mới chỉ có hiệu lực sau khi xác minh qua link. */
export function useChangeEmailViewModel(onSent: (email: string) => void) {
  const { account } = useUseCases();
  const online = useOnlineStatus();
  const email = useSession((s) => s.me?.email ?? '');
  const [pending, setPending] = useState<PendingEmailChange | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [availableAt, setAvailableAt] = useState<number | null>(null);
  const [fieldError, setFieldError] = useState<'emailTaken' | 'sameEmail' | 'wrongPassword' | null>(null);
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [busy, setBusy] = useState(false);
  const [once] = useState(createSingleFlight);
  const form = useForm<ChangeEmailForm>({ resolver: zodResolver(changeEmailSchema(email)), defaultValues: { email: '', password: '' } });

  useEffect(() => {
    account
      .getEmailChange()
      .then(setPending)
      .catch(() => setPending(null))
      .finally(() => setLoaded(true));
  }, [account]);

  const seconds = useSecondsLeft(availableAt);

  const fail = (e: unknown) => {
    const m = mapAccountError(e);
    if (m.kind === 'emailTaken' || m.kind === 'sameEmail') setFieldError(m.kind);
    else if (m.kind === 'wrongPassword') setFieldError('wrongPassword');
    else setAlert({ kind: alertKind(m), ...waitOf(m) });
  };
  const accept = (p: PendingEmailChange) => {
    setPending(p);
    setAvailableAt(nowMs() + p.resendAfter * 1000);
  };

  const submit = form.handleSubmit((v) =>
    once(async () => {
      setAlert(null);
      setFieldError(null);
      setBusy(true);
      try {
        const p = await account.requestEmailChange(v.email.trim(), v.password);
        accept(p);
        onSent(p.pendingEmail);
      } catch (e) {
        fail(e);
      } finally {
        setBusy(false);
      }
    }),
  );

  return {
    online,
    email,
    loaded,
    pending,
    busy,
    fieldError,
    alert,
    control: form.control,
    submit: () => void submit(),
    clearFieldError: () => setFieldError(null),
    /** Gửi lại và hủy chỉ có khi server có endpoint (API-67). */
    canManage: account.manageEmailChange,
    resendSeconds: seconds,
    resend: () =>
      once(async () => {
        if (!online || busy || seconds > 0) return;
        setAlert(null);
        setBusy(true);
        try {
          accept(await account.resendEmailChange());
        } catch (e) {
          fail(e);
        } finally {
          setBusy(false);
        }
      }),
    cancelChange: () =>
      once(async () => {
        if (!online || busy) return;
        setBusy(true);
        try {
          await account.cancelEmailChange();
          setPending(null);
          setAvailableAt(null);
        } catch (e) {
          fail(e);
        } finally {
          setBusy(false);
        }
      }),
  };
}

/** ViewModel 46 / 46b Xóa tài khoản (Account.Delete, BR-33): xem mất gì, kiểm outbox, nhập mật khẩu, xóa. */
export function useDeleteAccountViewModel() {
  const { account, profile, lesson, listening, challenge, settings, sync } = useUseCases();
  const online = useOnlineStatus();
  const userId = useSession((s) => s.me?.userId ?? null);
  const res = useSnapshotResource('profile', profile.snapshots, profile.getProfile);
  const [days, setDays] = useState<number | null>(null);
  const [check, setCheck] = useState<LogoutCheck | 'checking' | null>(null);
  const [fieldError, setFieldError] = useState<'wrongPassword' | 'confirmWord' | 'wrongOtp' | 'otpExpired' | null>(null);
  /** Tài khoản Google: sau khi gõ XÓA, server gửi OTP về email rồi nhập mã để xác thực lại. */
  const [otpSent, setOtpSent] = useState(false);
  /** Mốc (ms) được gửi lại mã; chặn nút "Gửi lại mã" tới lúc đó. */
  const [otpAvailableAt, setOtpAvailableAt] = useState<number | null>(null);
  const resendSeconds = useSecondsLeft(otpAvailableAt);
  const [alert, setAlert] = useState<AlertState | null>(null);
  const [busy, setBusy] = useState(false);
  const [once] = useState(createSingleFlight);
  // Tài khoản Google chưa có mật khẩu (CO-6) xác nhận bằng chữ XÓA; mặc định coi là có mật khẩu cho tới khi hồ sơ tải xong.
  const hasPassword = res.data?.hasPassword ?? true;
  const form = useForm<DeletePasswordForm>({
    resolver: zodResolver(hasPassword || otpSent ? deletePasswordSchema : deleteTextSchema),
    defaultValues: { password: '' },
  });
  const password = useWatch({ control: form.control, name: 'password' });

  useEffect(() => {
    account.getDeletionRetentionDays().then(setDays).catch(() => setDays(null));
  }, [account]);

  /** Trước khi sang 46b: đồng bộ outbox, còn bài chưa đồng bộ thì cảnh báo mất kết quả (BR-13). */
  const checkOutbox = async (): Promise<LogoutCheck> => {
    if (!userId) return { kind: 'clear' };
    return prepareLogout({ online, ...learnerOutboxes(userId, { lesson, listening, challenge, settings }, () => sync.worker.request('manual')) });
  };

  /** Gửi (hoặc gửi lại) OTP; true khi được vào ô nhập mã (đã gửi, hoặc 429 vì mã cũ còn hạn). Lỗi khác hiện banner. */
  const sendOtp = async (): Promise<boolean> => {
    const r = await sendDeleteOtp(account);
    if (r.kind === 'error') {
      setAlert({ kind: alertKind(r.error), ...waitOf(r.error) });
      return false;
    }
    setOtpAvailableAt(nowMs() + r.waitSec * 1000);
    return true;
  };

  const submit = form.handleSubmit((v) =>
    once(async () => {
      setAlert(null);
      setFieldError(null);
      setBusy(true);
      try {
        if (!hasPassword && !otpSent) {
          if (await sendOtp()) {
            setOtpSent(true);
            form.reset({ password: '' });
          }
          return;
        }
        const r = await account.deleteAccount(hasPassword ? { kind: 'password', password: v.password } : { kind: 'otp', code: v.password.trim() });
        useSession.getState().signOut({ kind: 'accountDeleted', deletionDate: r.deletionDate });
      } catch (e) {
        const m = mapAccountError(e);
        if (m.kind === 'wrongPassword') setFieldError('wrongPassword');
        else if (m.kind === 'wrongConfirmation') setFieldError(otpSent ? 'wrongOtp' : 'confirmWord');
        else if (m.kind === 'otpExpired') setFieldError('otpExpired');
        else setAlert({ kind: alertKind(m), ...waitOf(m) });
      } finally {
        setBusy(false);
      }
    }),
  );

  return {
    online,
    status: res.data ? ('ready' as const) : res.loading ? ('loading' as const) : (res.error ?? ('unknown' as const)),
    retry: res.refresh,
    summary: res.data ? deletionSummary(res.data) : [],
    retentionDays: days,
    check,
    startCheck: async () => {
      setCheck('checking');
      const r = await checkOutbox();
      setCheck(r.kind === 'clear' ? null : r);
      return r;
    },
    dismissCheck: () => setCheck(null),
    busy,
    fieldError,
    alert,
    control: form.control,
    canDelete: online && !busy && canDelete(password, hasPassword, otpSent),
    otpSent,
    /** Số giây còn lại trước khi được gửi lại mã (0 = gửi được). */
    resendSeconds,
    canResend: online && !busy && otpSent && resendSeconds === 0,
    resend: () =>
      once(async () => {
        if (!online || busy || resendSeconds > 0) return;
        setAlert(null);
        setFieldError(null);
        setBusy(true);
        try {
          if (await sendOtp()) form.reset({ password: '' });
        } finally {
          setBusy(false);
        }
      }),
    hasPassword,
    submit: () => void submit(),
    clearFieldError: () => setFieldError(null),
  };
}
