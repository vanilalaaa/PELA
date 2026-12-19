import { useTranslation } from 'react-i18next'
import { LoadingButton } from '@/core/ui/loading-button'
import type { SyncStatus } from './useJobDraft'

export interface SaveBarBlock {
  kind: string
  count?: number
}

/**
 * Thanh cố định đáy: nút lưu chỉ bật khi mọi mục hết lỗi (và đủ điều kiện của từng loại nhập); tắt thì ghi lý do.
 * `ns` là nhánh chữ: `<ns>.save.*` và `<ns>.preview.*`.
 */
export function SaveBar({ ns, block, sync, saving, onSave }: { ns: string; block: SaveBarBlock | null; sync: SyncStatus; saving: boolean; onSave: () => void }) {
  const { t } = useTranslation()
  const syncing = sync === 'dirty' || sync === 'saving'
  let reason = ''
  if (block && block.kind !== 'readOnly') reason = t(`${ns}.save.blocked.${block.kind}`, { count: block.count })
  else if (syncing) reason = t(`${ns}.save.blocked.saving`)
  const syncText = { idle: '', dirty: t(`${ns}.preview.dirty`), saving: t(`${ns}.preview.saving`), saved: t(`${ns}.preview.saved`), failed: t(`${ns}.preview.failed`) }[sync]
  return (
    <div data-testid="save-bar" className="sticky bottom-0 z-20 flex items-center gap-4 border-t border-gray-200 bg-white px-7 py-3">
      <p aria-live="polite" className={sync === 'failed' ? 'font-bold text-coral-700' : 'text-gray-500'}>
        {syncText}
      </p>
      <div className="ml-auto flex items-center gap-4">
        {reason ? <p className="text-caption font-bold text-gray-500">{reason}</p> : null}
        <LoadingButton loading={saving} loadingLabel={t(`${ns}.save.pending`)} disabled={!!block || syncing || sync === 'failed'} onClick={onSave}>
          {t(`${ns}.save.action`)}
        </LoadingButton>
      </div>
    </div>
  )
}
