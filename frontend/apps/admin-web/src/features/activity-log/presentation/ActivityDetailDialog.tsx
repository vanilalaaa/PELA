import { useTranslation } from 'react-i18next'
import { actionTypeKey, toDetailView, type ActivityEntry } from '@/core/application/adminActivity'
import { formatDate, formatTime } from '@/core/format'
import { ActionTag } from '@/core/ui/action-tag'
import { Button } from '@/core/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/core/ui/dialog'
import { useTargetText } from '@/core/ui/use-target-text'

/**
 * Hộp "Chi tiết thay đổi" (UC-30 bước 3, BR-35): bảng Trường / Trước / Sau và lý do nếu `detail` có; không có thì danh sách
 * khóa–giá trị của `detail` (đến khi có hình dạng cố định, API-70). Chỉ xem.
 */
export function ActivityDetailDialog({ entry, onClose }: { entry: ActivityEntry | null; onClose: () => void }) {
  return (
    <Dialog open={entry !== null} onOpenChange={(next) => !next && onClose()}>
      {entry ? <Body entry={entry} onClose={onClose} /> : null}
    </Dialog>
  )
}

function Body({ entry, onClose }: { entry: ActivityEntry; onClose: () => void }) {
  const { t } = useTranslation()
  const targetText = useTargetText()
  const view = toDetailView(entry.detail)
  const empty = (v: string | null) => (v === null || v === '' ? t('activity.detail.valueEmpty') : v)
  const nothing = view.changes.length === 0 && view.rows.length === 0 && view.reason === null
  const admin = entry.adminName ?? t('activity.unknownAdmin')
  const time = `${formatDate(entry.actedAt)} ${formatTime(entry.actedAt)}`

  return (
    <DialogContent className="w-150 max-w-[calc(100vw-2rem)]">
      <div className="flex items-start justify-between gap-4">
        <DialogTitle className="font-display text-heading font-bold text-gray-900">{t('activity.detail.title')}</DialogTitle>
        <ActionTag actionType={entry.actionType} />
      </div>
      <DialogDescription className="text-gray-500">{t('activity.detail.meta', { admin, target: targetText(entry), time })}</DialogDescription>
      <p className="text-caption font-semibold text-gray-500">{t(`activity.type.${actionTypeKey(entry.actionType)}`, { defaultValue: entry.actionType })}</p>

      {view.changes.length > 0 ? (
        <table aria-label={t('activity.detail.changes')} className="w-full overflow-hidden rounded-xl border border-gray-200 text-left">
          <thead className="bg-blue-50 text-caption font-extrabold tracking-wide text-gray-500 uppercase">
            <tr>
              <th scope="col" className="px-3 py-2">{t('activity.detail.field')}</th>
              <th scope="col" className="px-3 py-2">{t('activity.detail.before')}</th>
              <th scope="col" className="px-3 py-2">{t('activity.detail.after')}</th>
            </tr>
          </thead>
          <tbody>
            {view.changes.map((c) => (
              <tr key={c.field} className="border-t border-gray-100">
                <th scope="row" className="px-3 py-2 font-semibold text-gray-900">{c.field}</th>
                <td className="bg-coral-100 px-3 py-2 font-semibold break-words text-coral-700">{empty(c.before)}</td>
                <td className="bg-success-bg px-3 py-2 font-semibold break-words text-success-fg">{empty(c.after)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}

      {view.rows.length > 0 ? (
        <table aria-label={t('activity.detail.raw')} className="w-full overflow-hidden rounded-xl border border-gray-200 text-left">
          <thead className="bg-blue-50 text-caption font-extrabold tracking-wide text-gray-500 uppercase">
            <tr>
              <th scope="col" className="px-3 py-2">{t('activity.detail.key')}</th>
              <th scope="col" className="px-3 py-2">{t('activity.detail.value')}</th>
            </tr>
          </thead>
          <tbody>
            {view.rows.map((r) => (
              <tr key={r.key} className="border-t border-gray-100">
                <th scope="row" className="px-3 py-2 font-semibold text-gray-900">{r.key}</th>
                <td className="px-3 py-2 font-semibold break-words text-gray-700">{empty(r.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}

      {view.reason ? (
        <p className="rounded-xl bg-gray-100 px-3 py-2 text-gray-700">
          <span className="font-extrabold">{t('activity.detail.reason')}: </span>
          {view.reason}
        </p>
      ) : null}
      {nothing ? <p className="text-gray-500">{t('activity.detail.empty')}</p> : null}

      <div className="flex justify-end pt-1.5">
        <Button variant="secondary" onClick={onClose}>
          {t('common.close')}
        </Button>
      </div>
    </DialogContent>
  )
}
