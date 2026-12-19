import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { vi as t } from '@/test/viText'
import { DataTable, type Column } from './DataTable'

interface Row {
  id: string
  name: string
}
const schema: TableUrlSchema = {}
const columns: Column<Row>[] = [{ id: 'name', header: 'Tên', cell: (r) => r.name }]
const rows: Row[] = [1, 2, 3].map((i) => ({ id: `r${i}`, name: `Bài ${i}` }))

function Harness({ onReorder, disabled }: { onReorder: (ids: string[]) => void; disabled?: boolean }) {
  const url = useTableUrlState(schema)
  return <DataTable caption="Bảng" columns={columns} rows={rows} total={3} getRowId={(r) => r.id} getRowLabel={(r) => r.name} status="ready" url={url} reorder={{ onReorder, disabled }} />
}
function setup(props: { disabled?: boolean } = {}) {
  const onReorder = vi.fn()
  render(<RouterProvider router={createMemoryRouter([{ path: '/', element: <Harness onReorder={onReorder} {...props} /> }])} />)
  return { onReorder, user: userEvent.setup({ pointerEventsCheck: 0 }) }
}

describe('DataTable: đổi thứ tự (reorder)', () => {
  it('mỗi dòng có tay nắm, nút Lên và Xuống với aria-label theo tên dòng; dòng đầu không Lên, dòng cuối không Xuống', () => {
    setup()
    for (const n of [1, 2, 3]) {
      expect(screen.getByRole('button', { name: t('table.reorderHandle', { name: `Bài ${n}` }) })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: t('table.moveUp', { name: `Bài ${n}` }) })).toBeInTheDocument()
    }
    expect(screen.getByRole('button', { name: t('table.moveUp', { name: 'Bài 1' }) })).toBeDisabled()
    expect(screen.getByRole('button', { name: t('table.moveDown', { name: 'Bài 3' }) })).toBeDisabled()
    expect(screen.getByRole('columnheader', { name: t('table.orderColumn') })).toBeInTheDocument()
  })

  it('Xuống/Lên gửi thứ tự mới đầy đủ', async () => {
    const { onReorder, user } = setup()
    await user.click(screen.getByRole('button', { name: t('table.moveDown', { name: 'Bài 1' }) }))
    expect(onReorder).toHaveBeenLastCalledWith(['r2', 'r1', 'r3'])
    await user.click(screen.getByRole('button', { name: t('table.moveUp', { name: 'Bài 3' }) }))
    expect(onReorder).toHaveBeenLastCalledWith(['r1', 'r3', 'r2'])
  })

  it('đang lưu (disabled): khóa mọi nút', () => {
    setup({ disabled: true })
    expect(screen.getByRole('button', { name: t('table.moveDown', { name: 'Bài 1' }) })).toBeDisabled()
    expect(screen.getByRole('button', { name: t('table.reorderHandle', { name: 'Bài 2' }) })).toBeDisabled()
  })

  it('không có reorder thì không có cột thứ tự', () => {
    render(<RouterProvider router={createMemoryRouter([{ path: '/', element: <Plain /> }])} />)
    expect(screen.queryByRole('columnheader', { name: t('table.orderColumn') })).not.toBeInTheDocument()
  })
})

function Plain() {
  const url = useTableUrlState(schema)
  return <DataTable caption="Bảng" columns={columns} rows={rows} total={3} getRowId={(r) => r.id} status="ready" url={url} />
}
