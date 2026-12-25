import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createSingleFlight } from '../../../core/ui/logic/singleFlight';
import { useUseCases } from '../../../app/UseCasesContext';
import { forgotSchema, mapForgotError, type FieldErrors, type ForgotAlert, type ForgotForm } from './authForms';

/**
 * ViewModel 44b Lấy lại mật khẩu (UC-01 2.0.A2, Auth.Recover.Request): gửi mã tới email. API luôn trả 202
 * nên gửi xong là sang 44c, không tiết lộ email có tồn tại không. 429 OTP_RESEND_TOO_SOON (vừa xin mã, áp dụng cả với email
 * không có tài khoản nên cũng không lộ) cũng sang 44c, kèm câu báo; thời gian chờ đã lưu theo email để 44c đếm ngược.
 */
export function useForgotPasswordViewModel(onSent: (email: string, notice?: 'resendTooSoon') => void, initialEmail = '') {
  const { passwordResetCodes } = useUseCases();
  const form = useForm<ForgotForm>({ resolver: zodResolver(forgotSchema), defaultValues: { email: initialEmail } });
  const [alert, setAlert] = useState<ForgotAlert | null>(null);
  const [serverFieldErrors, setServerFieldErrors] = useState<FieldErrors>({});
  const [singleFlight] = useState(createSingleFlight);

  const submitForm = form.handleSubmit(async ({ email }) => {
    setAlert(null);
    setServerFieldErrors({});
    const outcome = await passwordResetCodes.request(email);
    if (outcome.kind === 'sent') onSent(email);
    else if (outcome.kind === 'tooSoon') onSent(email, 'resendTooSoon');
    else {
      const mapped = mapForgotError(outcome.error);
      setAlert(mapped.alert);
      setServerFieldErrors(mapped.fieldErrors);
    }
  });

  return {
    control: form.control,
    submitting: form.formState.isSubmitting,
    submit: () => singleFlight(() => submitForm()),
    alert,
    serverFieldErrors,
    clearServerError: () => setServerFieldErrors({}),
  };
}
