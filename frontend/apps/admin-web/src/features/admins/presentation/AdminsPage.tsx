import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { Info } from '@phosphor-icons/react'
import { useSession } from '@/app/session/sessionStore'
import { formatDate } from '@/core/format'
import { useDocumentTitle } from '@/core/hooks/useDocumentTitle'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { Avatar } from '@/core/ui/avatar'
import { DataTable, type Column } from '@/core/ui/data-table/DataTable'
import { DataTableToolbar } from '@/core/ui/data-table/DataTableToolbar'
import { EmptyState } from '@/core/ui/empty-state'
import { PageHeader } from '@/core/ui/page-header'
import { loginAccountOf, sortAdmins } from '../application/adminSort'
import { ADMIN_SORT_FIELDS, type AdminAccount } from '../application/types'
import { AdminProfileDialog } from './AdminProfileDialog'
import { AdminStatusText } from './AdminStatusText'
import { useAdminList } from './useAdminsData'

/** Khai báo URL: hằng số ngoài component. Danh bạ nhỏ, không phân trang; sắp xếp theo họ tên hoặc ngày tham gia ở client. */
const SCHEMA: TableUrlSchema = { sortable: ADMIN_SORT_FIELDS, defaultSort: { field: 'joinedAt', dir: 'asc' } }

/**
 * Danh bạ Admin (UC-17 bước 1–2, Figma 979:67359): họ tên, tài khoản, vai trò, trạng thái, ngày tham gia; tìm theo tên hoặc
 * email không phân biệt dấu; bấm một dòng mở hồ sơ chỉ xem (`?admin=`). Không chọn nhiều, không thao tác trên Admin khác (E1).
 */
export function AdminsPage() {
  const { t } = useTranslation()
  useDocumentTitle(t('pages.admins'))
  const url = useTableUrlState(SCHEMA)
  const [params, setParams] = useSearchParams()
  const me = useSession((s) => s.me)
  const list = useAdminList(url.state.q)
  const rows = useMemo(() => sortAdmins(list.data ?? [], url.state.sort), [list.data, url.state.sort])
  const openId = params.get('admin')

  const columns: Column<AdminAccount>[] = [
    {
      id: 'fullName',
      header: t('admins.cols.name'),
      cell: (r) => (
        <span className="flex items-center gap-2.5">
          <Avatar name={r.fullName} src={r.avatarUrl} />
          <span className="truncate font-bold text-gray-900">{r.fullName}</span>
          {r.userId === me?.adminId ? <span className="rounded-full bg-blue-50 px-2 py-0.5 text-caption font-extrabold text-blue-700">{t('admins.you')}</span> : null}
        </span>
      ),
      sortable: true,
      truncate: true,
      width: '20rem',
      titleText: (r) => r.fullName,
      pinned: 'left',
    },
    { id: 'account', header: t('admins.cols.account'), cell: (r) => loginAccountOf(r), truncate: true, width: '14rem', titleText: (r) => loginAccountOf(r) },
    { id: 'role', header: t('admins.cols.role'), cell: () => t('admins.role'), width: '9rem' },
    { id: 'status', header: t('admins.cols.status'), cell: (r) => <AdminStatusText status={r.status} />, width: '11rem' },
    { id: 'joinedAt', header: t('admins.cols.joined'), cell: (r) => <span className="whitespace-nowrap text-gray-500">{formatDate(r.joinedAt)}</span>, sortable: true },
  ]

  const status: 'loading' | 'error' | 'ready' = list.isError ? 'error' : list.data ? 'ready' : 'loading'
  const open = (r: AdminAccount) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      next.set('admin', r.userId)
      return next
    })
  const close = () =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('admin')
        return next
      },
      { replace: true },
    )

  return (
    <>
      <PageHeader
        title={t('pages.admins')}
        description={
          <span className="flex items-center gap-1.5 text-gray-500">
            <Info aria-hidden="true" size={16} weight="bold" />
            {t('admins.intro')}
          </span>
        }
      />
      <DataTable
        caption={t('admins.caption')}
        columns={columns}
        rows={rows}
        total={rows.length}
        getRowId={(r) => r.userId}
        getRowLabel={(r) => r.fullName}
        status={status}
        isFetching={list.isFetching && !list.isLoading}
        onRetry={() => void list.refetch()}
        url={url}
        onRowOpen={open}
        hidePagination
        footer={t('admins.footer', { count: rows.length })}
        emptyState={<EmptyState title={t('admins.empty.title')} description={t('admins.empty.body')} />}
        toolbar={<DataTableToolbar url={url} searchLabel={t('admins.searchLabel')} />}
      />
      <AdminProfileDialog adminId={openId} onClose={close} />
    </>
  )
}
