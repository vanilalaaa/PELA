import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BarChart } from './bar-chart'
import { LineChart } from './line-chart'

const points = [
  { key: 'a', label: '01/12', value: 2, previous: 1 },
  { key: 'b', label: '02/12', value: 5, previous: 3 },
  { key: 'c', label: '03/12', value: 0, previous: 4 },
]

describe('LineChart', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 600, height: 120, left: 0, top: 0, right: 600, bottom: 120, x: 0, y: 0, toJSON: () => ({}) })
  })
  afterEach(() => vi.restoreAllMocks())

  it('bảng ẩn có đủ điểm và cả kỳ trước', () => {
    render(<LineChart label="Nguoi hoc moi" points={points} seriesLabel="Ky nay" previousLabel="Ky truoc" periodLabel="Ngay" formatValue={(v) => String(v ?? '')} tooltip={(p) => `tip ${p.label}`} pointText={(p) => `txt ${p.label}`} />)
    const table = screen.getByRole('table', { name: 'Nguoi hoc moi' })
    expect(within(table).getAllByRole('row')).toHaveLength(4)
    expect(within(table).getByRole('columnheader', { name: 'Ky truoc' })).toBeInTheDocument()
  })

  it('Tab vào thanh trượt thì chọn điểm cuối; đổi giá trị (mũi tên) chuyển điểm; đọc aria-valuetext; Esc tắt tooltip', () => {
    render(<LineChart label="Nguoi hoc moi" points={points} seriesLabel="Ky nay" periodLabel="Ngay" formatValue={(v) => String(v ?? '')} tooltip={(p) => `tip ${p.label}`} pointText={(p) => `txt ${p.label}`} />)
    const slider = screen.getByRole('slider', { name: 'Nguoi hoc moi' })
    act(() => slider.focus())
    expect(screen.getByRole('tooltip')).toHaveTextContent('tip 03/12')
    expect(slider).toHaveAttribute('aria-valuetext', 'txt 03/12')
    fireEvent.change(slider, { target: { value: '1' } })
    expect(screen.getByRole('tooltip')).toHaveTextContent('tip 02/12')
    expect(slider).toHaveAttribute('aria-valuetext', 'txt 02/12')
    fireEvent.keyDown(slider, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('rê chuột chọn điểm gần nhất, rời khung thì tắt', () => {
    const { container } = render(<LineChart label="L" points={points} seriesLabel="Ky nay" periodLabel="Ngay" formatValue={(v) => String(v ?? '')} tooltip={(p) => `tip ${p.label}`} pointText={(p) => `txt ${p.label}`} />)
    const group = container.querySelector('input[type=range]')!.parentElement!
    fireEvent.pointerMove(group, { clientX: 300 })
    expect(screen.getByRole('tooltip')).toHaveTextContent('tip 02/12')
    fireEvent.pointerLeave(group)
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })
})

describe('BarChart', () => {
  const bars = [
    { key: 'A1', label: 'A1', value: 5 },
    { key: 'A2', label: 'A2', value: 3 },
  ]
  it('một nhóm cột: bảng ẩn không có cột kỳ trước; số trên đỉnh', () => {
    render(<BarChart label="Cap do" bars={bars} seriesLabel="So nguoi" categoryLabel="Cap" formatValue={String} tooltip={(b) => `tip ${b.label}`} barText={(b) => `txt ${b.label}`} />)
    const table = screen.getByRole('table', { name: 'Cap do' })
    expect(within(table).getAllByRole('columnheader')).toHaveLength(2)
    expect(screen.getAllByText('5').length).toBeGreaterThan(0)
  })
  it('bàn phím: Tab vào thanh trượt chọn cột đầu, đổi giá trị chuyển cột', () => {
    render(<BarChart label="Cap do" bars={bars} seriesLabel="So nguoi" categoryLabel="Cap" formatValue={String} tooltip={(b) => `tip ${b.label}`} barText={(b) => `txt ${b.label}`} />)
    const slider = screen.getByRole('slider', { name: 'Cap do' })
    act(() => slider.focus())
    expect(screen.getByRole('tooltip')).toHaveTextContent('tip A1')
    fireEvent.change(slider, { target: { value: '1' } })
    expect(screen.getByRole('tooltip')).toHaveTextContent('tip A2')
    expect(slider).toHaveAttribute('aria-valuetext', 'txt A2')
  })
})
