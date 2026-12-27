import { useState } from 'react';
import type { OtpStatus } from '../../../core/ui/components';
import { useSecondsLeft } from '../../../core/ui/hooks/useSecondsLeft';
import { OTP_LENGTH } from '../../../core/ui/logic/otp';
import { createSingleFlight } from '../../../core/ui/logic/singleFlight';
import { useUseCases } from '../../../app/UseCasesContext';
import type { PasswordResetTicket } from '../application';
import { mapForgotError, mapOtpError, resendButton, type ForgotAlert, type OtpAlert } from './authForms';

/**
 * ViewModel 44c Nhập mã (Auth.Recover.Verify): đủ 6 số thì tự xác thực (vẫn có nút Tiếp tục). Mã sai giữ nguyên số để gõ đè.
 * "Gửi lại mã": gửi được thì xóa các ô và báo đã gửi; 429 OTP_RESEND_TOO_SOON thì giữ các ô (mã đã nhận có thể còn hạn),
 * khóa nút và đếm ngược tới mốc lưu theo email (đếm đúng khi app vào nền hoặc rời màn rồi quay lại); 503 chỉ báo bận.
 * `notice`: 44b vừa nhận 429 nên mở màn này kèm câu báo.
 */
export function useOtpViewModel(email: string, onVerified: (ticket: PasswordResetTicket) => void, notice?: 'resendTooSoon') {
  const { auth, passwordResetCodes } = useUseCases();
  const [code, setCode] = useState('');
  const [status, setStatus] = useState<OtpStatus>('idle');
  const [alert, setAlert] = useState<OtpAlert | ForgotAlert | null>(notice ? { key: notice } : null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [availableAt, setAvailableAt] = useState(() => passwordResetCodes.availableAt(email));
  const [verifyOnce] = useState(createSingleFlight);
  const [resendOnce] = useState(createSingleFlight);
  const resendSeconds = useSecondsLeft(availableAt);
  const button = resendButton(resendSeconds, resending);

  const change = (next: string) => {
    setCode(next);
    if (status !== 'idle') setStatus('idle');
    if (alert?.key === 'invalidOtp') setAlert(null);
  };

  const verify = (value: string = code) =>
    verifyOnce(async () => {
      if (value.length !== OTP_LENGTH) return;
      setAlert(null);
      setResent(false);
      setVerifying(true);
      try {
        const ticket = await auth.verifyPasswordOtp(email, value);
        setStatus('correct');
        onVerified(ticket);
      } catch (error) {
        const mapped = mapOtpError(error);
        if (mapped.key === 'invalidOtp') setStatus('wrong');
        setAlert(mapped);
      } finally {
        setVerifying(false);
      }
    });

  /** Gửi lại mã; gửi được thì xóa các ô rồi gọi `onCleared` (màn đưa focus về ô đầu). */
  const resend = (onCleared?: () => void) =>
    resendOnce(async () => {
      if (button.disabled) return;
      setAlert(null);
      setResent(false);
      setResending(true);
      try {
        const outcome = await passwordResetCodes.request(email);
        if (outcome.kind === 'sent') {
          setCode('');
          setStatus('idle');
          onCleared?.();
          setResent(true);
        } else if (outcome.kind === 'tooSoon') {
          setAvailableAt(outcome.availableAt);
          setAlert({ key: 'resendTooSoon' });
        } else {
          setAlert(mapForgotError(outcome.error).alert);
        }
      } finally {
        setResending(false);
      }
    });

  return {
    code,
    change,
    status,
    alert,
    verifying,
    resending,
    resent,
    verify,
    resend,
    /** Nút "Gửi lại mã": khóa và nhãn; `resendSeconds` là số giây còn lại khi đang đếm. */
    resendButton: button,
    resendSeconds,
    canSubmit: code.length === OTP_LENGTH,
  };
}
