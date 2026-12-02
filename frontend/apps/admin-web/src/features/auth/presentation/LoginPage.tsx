import { zodResolver } from '@hookform/resolvers/zod'
import { useState, type FormEvent } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { useSession } from '@/app/session/sessionStore'
import { toSession } from '@/app/session/toSession'
import { useUseCases } from '@/app/useCases'
import { useDocumentTitle } from '@/core/hooks/useDocumentTitle'
import { FormField } from '@/core/ui/form-field'
import { InlineAlert } from '@/core/ui/inline-alert'
import { Input } from '@/core/ui/input'
import { errorId } from '@/core/ui/lib/ids'
import { LoadingButton } from '@/core/ui/loading-button'
import { PasswordInput } from '@/core/ui/password-input'
import type { LockWait } from '../application/lockCountdown'
import { useLockWait } from './useLockWait'
import { clearsPassword, mapLoginError, normalizeEmail, type LoginError } from '../application/loginErrors'
import { loginSchema, type LoginForm } from '../application/loginSchema'

/** Trang đăng nhập Admin (UC-15, Figma 975:56378). Nằm ngoài AdminLayout: không có Sidebar và Topbar. */
export function LoginPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { auth, serverClock } = useUseCases()
  const notice = useSession((s) => s.notice)
  useDocumentTitle(t('pages.login'))

  const [error, setError] = useState<LoginError | null>(null)
  const [pending, setPending] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    setFocus,
    control,
    formState: { errors },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    mode: 'onBlur',
    reValidateMode: 'onChange',
    defaultValues: { email: '', password: '' },
  })

  // Tạm khóa theo tài khoản (Auth.Login.Lockout): nhớ mốc khóa của từng email đã bị khóa. Đổi sang email khác thì ẩn
  // banner và bật nút; quay lại đúng email đó thì hiện lại banner với thời gian còn lại.
  const [locks, setLocks] = useState<Record<string, string | null>>({})
  const emailKey = normalizeEmail(useWatch({ control, name: 'email' }))
  const lockUntil = emailKey in locks ? locks[emailKey] : undefined
  const { wait, expired } = useLockWait(lockUntil ?? null, serverClock.offsetMs)
  const locked = lockUntil !== undefined && !expired

  const submit = handleSubmit(async ({ email, password }) => {
    if (pending) return
    setPending(true)
    setError(null)
    useSession.getState().clearNotice()
    try {
      const me = await auth.login(email, password)
      useSession.getState().signIn(toSession(me))
    } catch (cause) {
      const mapped = mapLoginError(cause)
      if (mapped.kind === 'notAdmin') {
        useSession.getState().forbid()
        void navigate('/403', { replace: true })
        return
      }
      if (mapped.kind === 'locked') setLocks((prev) => ({ ...prev, [normalizeEmail(email)]: mapped.until }))
      else setError(mapped)
      if (clearsPassword(mapped)) {
        setValue('password', '')
        setFocus('password')
      }
    } finally {
      setPending(false)
    }
  })
  const onSubmit = (e: FormEvent<HTMLFormElement>) => void submit(e)

  const banner = locked ? errorText({ kind: 'locked', until: lockUntil }, wait, t) : error ? errorText(error, wait, t) : null
  const noticeText = !banner && notice ? t(notice === 'expired' ? 'login.sessionExpired' : 'login.inactiveNotice') : null

  return (
    <div className="flex min-h-screen bg-white">
      <aside className="relative hidden w-160 shrink-0 flex-col items-center justify-center gap-4 bg-blue-50 px-16 text-center lg:flex">
        <span className="absolute top-8 left-8 rounded-full bg-blue-500 px-4 py-1.5 text-caption font-extrabold tracking-wide text-white">{t('login.chip')}</span>
        <img src="/brand/pela-logo-stacked.svg" alt="" width={168} height={260} />
        <h2 className="mt-6 max-w-sm font-display text-title font-bold text-gray-900">{t('login.headline')}</h2>
        <p className="max-w-xs text-gray-600">{t('login.tagline')}</p>
      </aside>
      <main className="flex flex-1 items-center justify-center px-6 py-10">
        <form noValidate onSubmit={onSubmit} className="flex w-full max-w-105 flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h1 className="font-display text-title font-bold text-gray-900">{t('login.title')}</h1>
            <p className="text-gray-500">{t('login.subtitle')}</p>
          </div>
          {banner ? <InlineAlert>{banner}</InlineAlert> : null}
          {noticeText ? <InlineAlert tone={notice === 'expired' ? 'info' : 'error'}>{noticeText}</InlineAlert> : null}
          <FormField label={t('login.email')} htmlFor="login-email" error={errors.email?.message ? t(`login.validation.${errors.email.message}`) : undefined}>
            <Input
              id="login-email"
              type="email"
              inputMode="email"
              autoComplete="username"
              placeholder={t('login.emailPlaceholder')}
              invalid={!!errors.email}
              aria-describedby={errors.email ? errorId('login-email') : undefined}
              readOnly={pending}
              {...register('email')}
            />
          </FormField>
          <FormField
            label={t('login.password')}
            htmlFor="login-password"
            error={errors.password?.message ? t(`login.validation.${errors.password.message}`) : undefined}
          >
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              placeholder={t('login.passwordPlaceholder')}
              invalid={!!errors.password}
              aria-describedby={errors.password ? errorId('login-password') : undefined}
              readOnly={pending}
              {...register('password')}
            />
          </FormField>
          <LoadingButton type="submit" loading={pending} loadingLabel={t('login.submitting')} disabled={locked} className="w-full">
            {t('login.submit')}
          </LoadingButton>
          <p className="text-center text-caption font-semibold text-balance text-gray-500">{t('login.support')}</p>
        </form>
      </main>
    </div>
  )
}

type T = (key: string, options?: Record<string, unknown>) => string

function errorText(error: LoginError, wait: LockWait | null, t: T): string {
  switch (error.kind) {
    case 'invalidCredentials':
      return t('login.errors.invalidCredentials')
    case 'locked': {
      const tail = wait
        ? t(wait.unit === 'seconds' ? 'login.errors.lockedWaitSeconds' : 'login.errors.lockedWaitMinutes', { count: wait.count })
        : t('login.errors.lockedWaitLater')
      return `${t('login.errors.locked')} ${tail}`
    }
    case 'inactive':
      return t('login.errors.inactive')
    case 'tooMany':
      return error.retryAfterSec ? t('login.errors.tooManySeconds', { count: error.retryAfterSec }) : t('login.errors.tooManyLater')
    case 'network':
      return t('login.errors.network')
    case 'server':
      return t('login.errors.server')
    default:
      return t('login.errors.unknown')
  }
}
