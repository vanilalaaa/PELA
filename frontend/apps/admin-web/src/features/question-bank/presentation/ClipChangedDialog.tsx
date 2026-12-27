import { useTranslation } from 'react-i18next'
import { Button } from '@/core/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/core/ui/dialog'

/**
 * Hỏi trước khi lưu (hoặc tạo audio) khi bài nghe đã được thay đổi ở nơi khác kể từ lúc dựng form (GAP-130):
 * tải lại bản mới (bỏ phần đang sửa), vẫn lưu đè, hoặc hủy để giữ phần đang sửa.
 */
export function ClipChangedDialog({ open, onReload, onOverwrite, onCancel }: { open: boolean; onReload: () => void; onOverwrite: () => void; onCancel: () => void }) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onCancel())}>
      <DialogContent>
        <DialogTitle className="font-display text-heading font-bold text-gray-900">{t('listening.edit.conflict.title')}</DialogTitle>
        <DialogDescription className="text-gray-700">{t('listening.edit.conflict.body')}</DialogDescription>
        <div className="flex justify-end gap-2.5 pt-1.5">
          <Button variant="ghost" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
          <Button variant="destructive-soft" onClick={onOverwrite}>
            {t('listening.edit.conflict.overwrite')}
          </Button>
          <Button onClick={onReload}>{t('listening.edit.conflict.reload')}</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
