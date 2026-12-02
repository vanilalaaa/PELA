import { useTranslation } from 'react-i18next'
import { Skeleton } from './skeleton'

/** Skeleton bảng khi đang tải: một dòng tiêu đề và `rows` dòng dữ liệu, `columns` cột. Vùng cha báo "đang tải" cho trình đọc màn hình. */
export function TableSkeleton({ rows = 8, columns = 6 }: { rows?: number; columns?: number }) {
  const { t } = useTranslation()
  const cols = Array.from({ length: columns }, (_, i) => i)
  return (
    <output aria-busy="true" aria-label={t('state.table.loading')} className="block overflow-hidden rounded-2xl border border-gray-200">
      <div className="flex gap-6 border-b border-gray-200 bg-gray-100 px-5 py-3.5">
        {cols.map((c) => (
          <Skeleton key={c} className="h-3 flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex items-center gap-6 border-b border-gray-100 px-5 py-4 last:border-b-0">
          {cols.map((c) => (
            <Skeleton key={c} className="h-4 flex-1" />
          ))}
        </div>
      ))}
    </output>
  )
}
