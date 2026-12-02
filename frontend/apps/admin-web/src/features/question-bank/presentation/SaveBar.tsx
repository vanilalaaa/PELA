import { useTranslation } from 'react-i18next'
import { LoadingButton } from '@/core/ui/loading-button'
import type { SaveBlock } from '../application/saveReadiness'
import type { SyncStatus } from './useClipsDraft'

/** Thanh cố định đáy: "Lưu vào kho" chỉ bật khi mọi bài hết lỗi và có audio khớp bản mới nhất; tắt thì ghi lý do. */
export function SaveBar({ block, sync, saving, onSave }: { block: SaveBlock | null; sync: SyncStatus; saving: boolean; onSave: () => void }) {
  const { t } = useTranslation()
  const syncing = sync === 'dirty' || sync === 'saving'
  let reason = ''
  if (block && block.kind !== 'readOnly') reason = t(`listening.save.blocked.${block.kind}`, { count: block.count })
  else if (syncing) reason = t('listening.save.blocked.saving')
  const syncText = { idle: '', dirty: t('listening.preview.dirty'), saving: t('listening.preview.saving'), saved: t('listening.preview.saved'), failed: t('listening.preview.failed') }[sync]
  return (
    <div data-testid="save-bar" className="sticky bottom-0 z-20 flex items-center gap-4 border-t border-gray-200 bg-white px-7 py-3">
      <p aria-live="polite" className={sync === 'failed' ? 'font-bold text-coral-700' : 'text-gray-500'}>
        {syncText}
      </p>
      <div className="ml-auto flex items-center gap-4">
        {reason ? <p className="text-caption font-bold text-gray-500">{reason}</p> : null}
        <LoadingButton loading={saving} loadingLabel={t('listening.save.pending')} disabled={!!block || syncing || sync === 'failed'} onClick={onSave}>
          {t('listening.save.action')}
        </LoadingButton>
      </div>
    </div>
  )
}
