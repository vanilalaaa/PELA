import { zodResolver } from '@hookform/resolvers/zod'
import { Camera, Lock } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { formatDate } from '@/core/format'
import { useDocumentTitle } from '@/core/hooks/useDocumentTitle'
import { Avatar } from '@/core/ui/avatar'
import { Button } from '@/core/ui/button'
import { ErrorState } from '@/core/ui/error-state'
import { FormField } from '@/core/ui/form-field'
import { InlineAlert } from '@/core/ui/inline-alert'
import { Input } from '@/core/ui/input'
import { errorId } from '@/core/ui/lib/ids'
import { LoadingButton } from '@/core/ui/loading-button'
import { Skeleton } from '@/core/ui/skeleton'
import { UnsavedChangesGuard } from '@/core/ui/unsaved-changes-guard'
import { canRetryAvatar, mapProfileError } from '../application/profileErrors'
import { FULL_NAME_MAX, profileSchema, type ProfileForm } from '../application/profileSchema'
import { loginAccountOf, type MyProfile } from '../application/types'
import { useChangeAvatar, useMyProfile, useSaveName } from './useProfileData'

/**
 * Hồ sơ của tôi (UC-17 bước 3, Figma 979:68198): chỉ đổi họ tên và ảnh đại diện; tài khoản đăng nhập chỉ đọc; không có mật khẩu (AS-15).
 * Ảnh: JPG hoặc PNG, giới hạn do server quyết (`AVATAR_TOO_LARGE`, `AVATAR_UNSUPPORTED_TYPE`), client không viết cứng số.
 */
export function ProfilePage() {
  const { t } = useTranslation()
  useDocumentTitle(t('pages.profile'))
  const query = useMyProfile()

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto px-7 py-6">
      <h1 data-page-title tabIndex={-1} className="sr-only">
        {t('pages.profile')}
      </h1>
      {query.isError ? (
        <ErrorState onRetry={() => void query.refetch()} />
      ) : !query.data ? (
        <output aria-label={t('common.loading')} className="flex w-130 flex-col items-center gap-4 rounded-2xl border border-gray-300 bg-white px-10 py-9">
          <Skeleton className="size-28 rounded-full" />
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-13 w-full" />
          <Skeleton className="h-13 w-full" />
        </output>
      ) : (
        <ProfileCard profile={query.data} />
      )}
    </div>
  )
}

function ProfileCard({ profile }: { profile: MyProfile }) {
  const { t } = useTranslation()
  const [error, setError] = useState<string | null>(null)
  // Ảnh vừa gửi lỗi tạm thời (mạng, máy chủ): giữ lại để "Thử lại" gửi đúng ảnh đó.
  const [retryFile, setRetryFile] = useState<File | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const form = useForm<ProfileForm>({ resolver: zodResolver(profileSchema), mode: 'onBlur', reValidateMode: 'onChange', values: { fullName: profile.fullName } })
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = form
  // Lỗi lưu tên thay câu lỗi đang hiện, nên bỏ ảnh đang chờ thử lại: nút Thử lại không được đi kèm lỗi của tên.
  const save = useSaveName((message) => {
    setError(message)
    setRetryFile(null)
  })
  const avatar = useChangeAvatar(setError)
  const sendAvatar = (file: File) => {
    setError(null)
    setRetryFile(null)
    avatar.mutate(file, { onError: (e) => setRetryFile(canRetryAvatar(mapProfileError(e)) ? file : null) })
  }
  const busy = save.isPending

  const onSubmit = handleSubmit(({ fullName }) => {
    if (busy) return
    setError(null)
    setRetryFile(null)
    save.mutate(fullName, { onSuccess: ({ fullName: saved }) => reset({ fullName: saved }) })
  })
  const nameError = errors.fullName?.message ? t(`profile.validation.${errors.fullName.message}`, { max: FULL_NAME_MAX }) : undefined

  return (
    <form noValidate onSubmit={(e) => void onSubmit(e)} className="flex w-130 max-w-full flex-col gap-5.5 rounded-2xl border border-gray-300 bg-white px-10 py-9 shadow-sm">
      <UnsavedChangesGuard dirty={isDirty} />
      <div className="flex flex-col items-center gap-2.5">
        <div className="relative size-28">
          <Avatar name={profile.fullName} src={profile.avatarUrl} className="size-28 text-avatar-lg" />
          <button
            type="button"
            aria-label={t('profile.changeAvatar')}
            aria-busy={avatar.isPending}
            disabled={avatar.isPending}
            onClick={() => fileRef.current?.click()}
            className="absolute right-0 bottom-0 flex size-9.5 cursor-pointer items-center justify-center rounded-full border-3 border-white bg-blue-500 text-white hover:bg-blue-700 disabled:cursor-progress disabled:opacity-70"
          >
            <Camera aria-hidden="true" size={20} weight="bold" />
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg"
            aria-label={t('profile.changeAvatar')}
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              sendAvatar(file)
            }}
          />
        </div>
        <p className="font-display text-heading font-bold text-gray-900">{profile.fullName}</p>
        <p className="font-semibold text-gray-500">{t('profile.joined', { date: formatDate(profile.joinedAt) })}</p>
        <p className="text-caption font-semibold text-gray-400">{avatar.isPending ? t('profile.uploading') : t('profile.avatarHint')}</p>
      </div>
      <hr className="border-gray-200" />

      {error ? (
        <InlineAlert>
          {error}
          {retryFile && !avatar.isPending ? (
            <Button variant="secondary" size="sm" className="mt-2 flex" onClick={() => sendAvatar(retryFile)}>
              {t('common.retry')}
            </Button>
          ) : null}
        </InlineAlert>
      ) : null}

      <FormField label={t('profile.fullName')} htmlFor="profile-name" error={nameError}>
        <Input id="profile-name" autoComplete="name" invalid={!!errors.fullName} aria-describedby={errors.fullName ? errorId('profile-name') : undefined} readOnly={busy} {...register('fullName')} />
      </FormField>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="profile-account" className="font-extrabold text-gray-900">
          {t('profile.account')}
        </label>
        <div className="relative">
          <Lock aria-hidden="true" size={22} weight="bold" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-gray-400" />
          <Input id="profile-account" value={loginAccountOf(profile)} readOnly disabled aria-describedby="profile-account-hint" className="bg-gray-100 pl-12" />
        </div>
        <p id="profile-account-hint" className="text-caption font-bold text-gray-500">
          {t('profile.accountHint')}
        </p>
      </div>

      <div className="flex gap-2.5 pt-1">
        <Button variant="ghost" className="flex-1" disabled={busy || !isDirty} onClick={() => { reset(); setError(null) }}>
          {t('profile.cancel')}
        </Button>
        <LoadingButton type="submit" className="flex-1" loading={busy} loadingLabel={t('profile.saving')} disabled={!isDirty && !busy}>
          {t('profile.save')}
        </LoadingButton>
      </div>
    </form>
  )
}
