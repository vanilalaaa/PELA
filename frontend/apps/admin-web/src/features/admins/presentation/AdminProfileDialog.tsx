import { Eye, User, X } from '@phosphor-icons/react'
import { ApiRequestError } from '@pela/api-contract'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { formatDate, formatNumber, formatTime } from '@/core/format'
import { ActionTag } from '@/core/ui/action-tag'
import { Avatar } from '@/core/ui/avatar'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/core/ui/dialog'
import { ErrorState } from '@/core/ui/error-state'
import { Skeleton } from '@/core/ui/skeleton'
import { useTargetText } from '@/core/ui/use-target-text'
import { loginAccountOf } from '../application/adminSort'
import { AdminStatusText } from './AdminStatusText'
import { useAdminDetail } from './useAdminsData'

const RECENT_SHOWN = 5

/**
 * Hộp hồ sơ chỉ xem của một Admin (UC-17 bước 2, Figma 979:67609): thông tin, vai trò, ngày tham gia, số thao tác 30 ngày,
 * các thao tác gần nhất kèm liên kết sang Nhật ký đã lọc theo Admin. Không có nút sửa hay đình chỉ (UC-17 E1).
 */
export function AdminProfileDialog({ adminId, onClose }: { adminId: string | null; onClose: () => void }) {
  return (
    <Dialog open={adminId !== null} onOpenChange={(next) => !next && onClose()}>
      {adminId ? <Body adminId={adminId} onClose={onClose} /> : null}
    </Dialog>
  )
}

function Body({ adminId, onClose }: { adminId: string; onClose: () => void }) {
  const { t } = useTranslation()
  const detail = useAdminDetail(adminId)
  const targetText = useTargetText()
  const data = detail.data
  const notFound = detail.error instanceof ApiRequestError && detail.error.status === 404

  return (
    <DialogContent className="w-150 max-w-[calc(100vw-2rem)]">
      <DialogTitle className="sr-only">{t('admins.dialog.title')}</DialogTitle>
      {detail.isError ? (
        notFound ? (
          <p className="py-10 text-center text-gray-700">{t('admins.dialog.notFound')}</p>
        ) : (
          <ErrorState onRetry={() => void detail.refetch()} />
        )
      ) : !data ? (
        <div role="status" aria-label={t('common.loading')} className="flex flex-col gap-4">
          <Skeleton className="h-12 w-2/3" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <Avatar name={data.admin.fullName} src={data.admin.avatarUrl} className="size-11" />
              <div className="flex flex-col gap-0.5">
                <p className="flex items-center gap-2 font-display text-heading font-bold text-gray-900">
                  {data.admin.fullName}
                  <AdminStatusText status={data.admin.status} className="text-body" />
                </p>
                <p className="flex items-center gap-1.5 text-gray-500">
                  <User aria-hidden="true" size={14} weight="bold" />
                  {loginAccountOf(data.admin)}
                </p>
              </div>
            </div>
            <button type="button" aria-label={t('admins.dialog.close')} onClick={onClose} className="flex size-9 cursor-pointer items-center justify-center rounded-full text-gray-500 hover:bg-gray-100">
              <X aria-hidden="true" size={20} weight="bold" />
            </button>
          </div>

          <dl className="grid grid-cols-3 gap-3">
            {[
              [t('admins.dialog.role'), t('admins.role')],
              [t('admins.dialog.joined'), formatDate(data.admin.joinedAt)],
              [t('admins.dialog.actions30d'), data.actions30d === null ? t('admins.dialog.noCount') : formatNumber(data.actions30d)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-gray-100 px-3.5 py-2.5">
                <dt className="text-caption font-semibold text-gray-500">{label}</dt>
                <dd className="font-extrabold text-gray-900">{value}</dd>
              </div>
            ))}
          </dl>

          <section aria-labelledby={`recent-${adminId}`} className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <h3 id={`recent-${adminId}`} className="font-display text-body font-bold text-gray-900">
                {t('admins.dialog.recent')}
              </h3>
              <Link to={`/activity-log?adminId=${adminId}`} onClick={onClose} className="font-extrabold text-blue-700 hover:underline">
                {t('admins.dialog.viewInLog')} →
              </Link>
            </div>
            {data.recentActions.length === 0 ? (
              <p className="py-3 text-gray-500">{t('admins.dialog.noRecent')}</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {data.recentActions.slice(0, RECENT_SHOWN).map((e) => (
                  <li key={e.logId} className="grid grid-cols-[10rem_9rem_1fr] items-center gap-3 py-2">
                    <span className="text-gray-500">{`${formatDate(e.actedAt)} ${formatTime(e.actedAt)}`}</span>
                    <ActionTag actionType={e.actionType} />
                    <span className="truncate text-gray-700">{targetText(e)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <DialogDescription className="flex items-center gap-2 rounded-xl bg-blue-50 px-3.5 py-2.5 font-semibold text-blue-700">
            <Eye aria-hidden="true" size={18} weight="bold" />
            {t('admins.dialog.readonly')}
          </DialogDescription>
        </>
      )}
    </DialogContent>
  )
}
