import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useSession } from '@/app/session/sessionStore'
import { useUseCases } from '@/app/useCases'
import { notify } from '@/core/ui/notify'
import { mapProfileError, type ProfileFailure } from '../application/profileErrors'

export const profileKeys = { me: (id: string) => ['profile', id] as const }

/** Hồ sơ của chính Admin đang đăng nhập (id lấy từ phiên). 404 không thử lại. */
export function useMyProfile() {
  const { profile } = useUseCases()
  const adminId = useSession((s) => s.me?.adminId ?? null)
  return useQuery({ queryKey: profileKeys.me(adminId ?? ''), queryFn: () => profile.load(adminId!), enabled: adminId !== null, retry: false })
}

/** Chữ hiển thị cho một lỗi lưu hồ sơ hoặc đổi ảnh (vi.json `profile.errors.*`; giới hạn ảnh lấy từ server). */
export function useFailureText(): (failure: ProfileFailure) => string {
  const { t } = useTranslation()
  return (failure) => {
    if (failure.kind === 'avatarTooLarge') return failure.maxMb === null ? t('profile.errors.avatarTooLargeNoMax') : t('profile.errors.avatarTooLarge', { max: failure.maxMb })
    return t(`profile.errors.${failure.kind}`)
  }
}

/** Lưu họ tên: cập nhật Topbar, làm mới danh bạ và nhật ký (BR-35 ghi `admin.update_profile`). */
export function useSaveName(onError: (message: string) => void) {
  const { t } = useTranslation()
  const { profile } = useUseCases()
  const qc = useQueryClient()
  const failureText = useFailureText()
  return useMutation({
    mutationFn: (fullName: string) => profile.saveName(fullName),
    onSuccess: ({ fullName }) => {
      useSession.getState().patchMe({ fullName })
      void qc.invalidateQueries({ queryKey: ['profile'] })
      void qc.invalidateQueries({ queryKey: ['admins'] })
      void qc.invalidateQueries({ queryKey: ['activity-log'] })
      notify.success(t('profile.saved'))
    },
    onError: (e) => onError(failureText(mapProfileError(e))),
  })
}

/** Đổi ảnh đại diện: không kiểm ở client, lỗi hiện theo mã server. */
export function useChangeAvatar(onError: (message: string) => void) {
  const { t } = useTranslation()
  const { profile } = useUseCases()
  const qc = useQueryClient()
  const failureText = useFailureText()
  return useMutation({
    mutationFn: (file: File) => profile.changeAvatar(file),
    onSuccess: ({ avatarUrl }) => {
      useSession.getState().patchMe({ avatarUrl })
      void qc.invalidateQueries({ queryKey: ['profile'] })
      void qc.invalidateQueries({ queryKey: ['admins'] })
      notify.success(t('profile.avatarSaved'))
    },
    onError: (e) => onError(failureText(mapProfileError(e))),
  })
}
