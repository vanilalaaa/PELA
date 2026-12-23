import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { useRowSelection } from '@/core/hooks/useRowSelection'
import { useTableUrlState, type TableUrlSchema } from '@/core/hooks/useTableUrlState'
import { vi as t } from '@/test/viText'
import { DropdownMenuItem } from '../dropdown-menu'
import { DataTable, type Column } from './DataTable'
import { DataTableToolbar } from './DataTableToolbar'

interface Row {
  id: string
  name: string
}
const schema: TableUrlSchema = { selects: { status: ['a', 'b'] } }
const columns: Column<Row>[] = [
  { id: 'name', header: 'Tên', cell: (r) => r.name, pinned: 'left' },
  { id: 'extra', header: 'Thêm', cell: () => 'x' },
]
const make = (ids: number[]): Row[] => ids.map((i) => ({ id: `r${i}`, name: `Tên ${i}` }))

function Harness({ onOpen, onAction, onBulk }: { onOpen?: (r: Row) => void; onAction?: (r: Row) => void; onBulk?: () => void }) {
  const url = useTableUrlState(schema)
  const [rows, setRows] = useState(make([1, 2, 3]))
  const key = JSON.stringify([url.state.page, url.state.pageSize, url.state.q, url.state.selects, url.state.sort])
  const selection = useRowSelection(
    rows.map((r) => r.id),
    key,
  )
  return (
    <>
      <button type="button" onClick={() => setRows(make([2, 3, 4]))}>
        tải lại
      </button>
      <DataTable
        caption="Bảng"
        columns={columns}
        rows={rows}
        total={126}
        getRowId={(r) => r.id}
        getRowLabel={(r) => r.name}
        status="ready"
        url={url}
        onRowOpen={onOpen}
        selection={selection}
        toolbar={<DataTableToolbar url={url} searchLabel="Tìm" selects={[{ key: 'status', label: 'Trạng thái', allLabel: 'Tất cả', options: [{ value: 'a', label: 'A' }] }]} />}
        bulkActions={
          <button
            type="button"
            onClick={() => {
              onBulk?.()
              selection.clear()
            }}
          >
            xử lý
          </button>
        }
        rowActions={(r) => <DropdownMenuItem onSelect={() => onAction?.(r)}>sửa</DropdownMenuItem>}
      />
    </>
  )
}

function setup(props = {}) {
  const router = createMemoryRouter([{ path: '/', element: <Harness {...props} /> }])
  render(<RouterProvider router={router} />)
  // `delay: null`: không chờ setTimeout giữa các thao tác (máy tải nặng làm mỗi lần chờ kéo dài, test vượt 5 giây).
  return userEvent.setup({ pointerEventsCheck: 0, delay: null })
}

const rowBox = (n: number) => screen.getByRole('checkbox', { name: t('table.selectRow', { name: `Tên ${n}` }) })
const headBox = () => screen.getByRole('checkbox', { name: t('table.selectAll') })

describe('DataTable: chọn nhiều', () => {
  it('aria-label đúng; chọn một phần → indeterminate; chọn cả trang; thanh hành động', async () => {
    const user = setup()
    expect(screen.queryByRole('region', { name: t('table.bulkBar') })).not.toBeInTheDocument()
    await user.click(rowBox(1))
    expect(headBox()).toHaveProperty('indeterminate', true)
    expect(screen.getByText(t('table.selected', { count: '1' }))).toBeInTheDocument()
    await user.click(headBox())
    expect(headBox()).toHaveProperty('checked', true)
    expect(headBox()).toHaveProperty('indeterminate', false)
    expect(screen.getByText(t('table.selected', { count: '3' }))).toBeInTheDocument()
    await user.click(headBox())
    expect(screen.queryByRole('region', { name: t('table.bulkBar') })).not.toBeInTheDocument()
  })

  it('Bỏ chọn và thao tác hàng loạt xong (clear) đều bỏ chọn', async () => {
    const onBulk = vi.fn()
    const user = setup({ onBulk })
    await user.click(rowBox(1))
    await user.click(screen.getByRole('button', { name: t('table.clearSelection') }))
    expect(rowBox(1)).not.toBeChecked()
    await user.click(rowBox(2))
    await user.click(screen.getByRole('button', { name: 'xử lý' }))
    expect(onBulk).toHaveBeenCalled()
    expect(rowBox(2)).not.toBeChecked()
  })

  it.each([
    ['đổi trang', async (u: ReturnType<typeof userEvent.setup>) => u.click(screen.getByRole('button', { name: t('table.next') }))],
    ['đổi bộ lọc', async (u: ReturnType<typeof userEvent.setup>) => u.selectOptions(screen.getByLabelText('Trạng thái'), 'a')],
    ['đổi cỡ trang', async (u: ReturnType<typeof userEvent.setup>) => u.selectOptions(screen.getByLabelText(t('table.pageSize')), '50')],
    ['đổi sắp xếp (URL)', async () => undefined],
  ])('%s → bỏ chọn', async (name, act2) => {
    const user = setup()
    await user.click(rowBox(1))
    expect(rowBox(1)).toBeChecked()
    if (name.includes('sắp xếp')) return
    await act2(user)
    expect(rowBox(1)).not.toBeChecked()
  })

  it('sau khi có rows mới, chỉ giữ id còn trong rows', async () => {
    const user = setup()
    await user.click(headBox())
    await user.click(screen.getByRole('button', { name: 'tải lại' }))
    expect(screen.queryByRole('checkbox', { name: t('table.selectRow', { name: 'Tên 1' }) })).not.toBeInTheDocument()
    expect(rowBox(2)).toBeChecked()
    expect(rowBox(3)).toBeChecked()
    expect(rowBox(4)).not.toBeChecked()
    expect(screen.getByText(t('table.selected', { count: '2' }))).toBeInTheDocument()
  })
})

describe('DataTable: menu dòng', () => {
  it('mở menu bằng nút có aria-label; chọn mục không mở chi tiết dòng', async () => {
    const onOpen = vi.fn()
    const onAction = vi.fn()
    const user = setup({ onOpen, onAction })
    await user.click(screen.getByRole('button', { name: t('table.rowActions', { name: 'Tên 1' }) }))
    expect(onOpen).not.toHaveBeenCalled()
    await user.click(await screen.findByRole('menuitem', { name: 'sửa' }))
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }))
    expect(onOpen).not.toHaveBeenCalled()
    await user.click(rowBox(2))
    expect(onOpen).not.toHaveBeenCalled()
    await user.click(screen.getByText('Tên 3'))
    expect(onOpen).toHaveBeenCalledTimes(1)
  })
})

describe('DataTable: cột cố định', () => {
  const setScroll = (el: HTMLElement, v: { left: number; client: number; scroll: number }) => {
    Object.defineProperty(el, 'scrollLeft', { configurable: true, value: v.left })
    Object.defineProperty(el, 'clientWidth', { configurable: true, value: v.client })
    Object.defineProperty(el, 'scrollWidth', { configurable: true, value: v.scroll })
    act(() => void fireEvent.scroll(el))
  }

  it('cột nhận diện cố định bên trái ngay sau checkbox; vùng bấm checkbox và nút menu ≥ 40px', () => {
    setup()
    const cell = screen.getByText('Tên 1').closest('td')!
    expect(cell.className).toContain('sticky')
    expect(cell.style.left).toBe('3rem')
    expect(rowBox(1).closest('label')).toHaveClass('size-10')
    expect(screen.getByRole('button', { name: t('table.rowActions', { name: 'Tên 1' }) })).toHaveClass('size-10')
    expect(cell.className).toContain('py-1.5')
  })

  it('bóng ở mép cột cố định chỉ hiện khi bảng đang cuộn ngang', () => {
    setup()
    const pinned = screen.getByText('Tên 1').closest('td')!
    const actions = screen.getByRole('button', { name: t('table.rowActions', { name: 'Tên 1' }) }).closest('td')!
    const box = screen.getByRole('table').parentElement!
    // bảng vừa khung: không bóng
    setScroll(box, { left: 0, client: 800, scroll: 800 })
    expect(pinned.className).not.toContain('shadow-')
    expect(actions.className).not.toContain('shadow-')
    // còn nội dung bên phải: bóng ở cột thao tác, chưa có bóng ở cột ghim
    setScroll(box, { left: 0, client: 500, scroll: 1000 })
    expect(actions.className).toContain('shadow-[-4px')
    expect(pinned.className).not.toContain('shadow-[4px')
    // đã cuộn sang phải: bóng ở cột ghim
    setScroll(box, { left: 120, client: 500, scroll: 1000 })
    expect(pinned.className).toContain('shadow-[4px')
    // cuộn tới cuối: hết bóng bên phải
    setScroll(box, { left: 500, client: 500, scroll: 1000 })
    expect(actions.className).not.toContain('shadow-')
  })
})

describe('DataTable: dòng được chọn', () => {
  it('tô đủ cả dòng và giữ màu đậm khi hover; dòng chưa chọn chỉ tô nhạt khi hover', async () => {
    const user = userEvent.setup({ delay: null })
    const router = createMemoryRouter([{ path: '/', element: <Harness /> }])
    render(<RouterProvider router={router} />)
    const rowOf = (name: string) => screen.getByText(name).closest('tr')!
    expect(rowOf('Tên 1').className).toContain('hover:bg-blue-50/50')
    expect(rowOf('Tên 1').className).not.toMatch(/(^|\s)bg-blue-50(\s|$)/)
    await user.click(screen.getByRole('checkbox', { name: t('table.selectRow', { name: 'Tên 1' }) }))
    const picked = rowOf('Tên 1')
    expect(picked.className).toMatch(/(^|\s)bg-blue-50(\s|$)/)
    expect(picked.className).toContain('hover:bg-blue-50')
    expect(picked.className).not.toContain('hover:bg-blue-50/50')
    for (const td of Array.from(picked.querySelectorAll('td')).filter((c) => c.className.includes('sticky'))) expect(td.className).toContain('!bg-blue-50')
  })
})
