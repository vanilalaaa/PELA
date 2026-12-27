import { act, render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { parseTableState, useTableUrlState, type TableUrl, type TableUrlSchema } from './useTableUrlState'

const schema: TableUrlSchema = {
  sortable: ['name', 'createdAt'],
  defaultSort: { field: 'createdAt', dir: 'desc' },
  selects: { status: ['active', 'suspended'] },
  dateRange: true,
}

function setup(url: string) {
  const out = {} as { url: TableUrl; search: string }
  const report = (url: TableUrl, search: string) => Object.assign(out, { url, search })
  function Probe() {
    const url = useTableUrlState(schema)
    report(url, useLocation().search)
    return null
  }
  const router = createMemoryRouter([{ path: '/', element: <Probe /> }], { initialEntries: [url] })
  render(<RouterProvider router={router} />)
  return { out, router }
}

const parse = (qs: string) => parseTableState(new URLSearchParams(qs), schema)

describe('parseTableState', () => {
  it('URL rỗng → mặc định', () => {
    expect(parse('')).toEqual({ q: '', selects: { status: null }, from: null, to: null, period: null, sort: { field: 'createdAt', dir: 'desc' }, page: 1, pageSize: 20 })
  })
  it('đọc đủ giá trị hợp lệ', () => {
    const s = parse('q=ha&status=active&from=2026-11-01&to=2026-11-30&sort=name:asc&page=3&pageSize=50')
    expect(s).toMatchObject({ q: 'ha', selects: { status: 'active' }, from: '2026-11-01', to: '2026-11-30', sort: { field: 'name', dir: 'asc' }, page: 3, pageSize: 50 })
  })
  it.each([
    ['page=0', 'page', 1],
    ['page=-2', 'page', 1],
    ['page=abc', 'page', 1],
    ['page=2.5', 'page', 1],
    ['pageSize=30', 'pageSize', 20],
    ['pageSize=x', 'pageSize', 20],
  ])('giá trị sai %s bị bỏ', (qs, key, expected) => expect(parse(qs)[key as 'page' | 'pageSize']).toBe(expected))
  it('sort cột lạ hoặc hướng lạ → sort mặc định; select ngoài danh sách và ngày sai → bỏ', () => {
    expect(parse('sort=hack:asc').sort).toEqual({ field: 'createdAt', dir: 'desc' })
    expect(parse('sort=name:up').sort).toEqual({ field: 'createdAt', dir: 'desc' })
    expect(parse('status=deleted').selects.status).toBeNull()
    expect(parse('from=2026-02-30&to=abc')).toMatchObject({ from: null, to: null })
  })
  it('q được trim; chỉ khoảng trắng → rỗng', () => {
    expect(parse('q=%20%20ha%20').q).toBe('ha')
    expect(parse('q=%20%20').q).toBe('')
  })
})

describe('useTableUrlState', () => {
  it('đổi bộ lọc, ô tìm, cỡ trang, sắp xếp → về trang 1; mặc định không ghi lên URL', () => {
    const { out } = setup('/?page=4')
    act(() => out.url.setSelect('status', 'active'))
    expect(out.search).toBe('?status=active')
    act(() => out.url.setPage(3))
    act(() => out.url.setPageSize(50))
    expect(out.search).toBe('?status=active&pageSize=50')
    act(() => out.url.setPage(2))
    act(() => out.url.setQ('  hà '))
    expect(out.search).toBe('?q=h%C3%A0&status=active&pageSize=50')
    act(() => out.url.toggleSort('name'))
    expect(out.search).toContain('sort=name%3Aasc')
    expect(out.search).not.toContain('page=')
  })
  it('q rỗng hoặc chỉ khoảng trắng bị xóa khỏi URL và không tính là bộ lọc', () => {
    const { out } = setup('/?q=abc')
    expect(out.url.hasFilters).toBe(true)
    act(() => out.url.setQ('   '))
    expect(out.search).toBe('')
    expect(out.url.hasFilters).toBe(false)
  })
  it('sắp xếp: tăng → giảm → quay về sort mặc định của trang', () => {
    const { out } = setup('/')
    act(() => out.url.toggleSort('name'))
    expect(out.url.state.sort).toEqual({ field: 'name', dir: 'asc' })
    act(() => out.url.toggleSort('name'))
    expect(out.url.state.sort).toEqual({ field: 'name', dir: 'desc' })
    act(() => out.url.toggleSort('name'))
    expect(out.url.state.sort).toEqual({ field: 'createdAt', dir: 'desc' })
    expect(out.search).toBe('')
  })
  it('cột mặc định: bấm chỉ đảo tăng/giảm', () => {
    const { out } = setup('/')
    act(() => out.url.toggleSort('createdAt'))
    expect(out.url.state.sort).toEqual({ field: 'createdAt', dir: 'asc' })
    act(() => out.url.toggleSort('createdAt'))
    expect(out.url.state.sort).toEqual({ field: 'createdAt', dir: 'desc' })
  })
  it('Back khôi phục bộ lọc và trang trước đó (đẩy lịch sử); gõ tìm thì thay thế, không thêm lịch sử', async () => {
    const { out, router } = setup('/')
    act(() => out.url.setPage(2))
    act(() => out.url.setSelect('status', 'suspended'))
    expect(out.search).toBe('?status=suspended')
    await act(() => router.navigate(-1))
    expect(out.search).toBe('?page=2')
    expect(out.url.state.page).toBe(2)
    await act(() => router.navigate(-1))
    expect(out.search).toBe('')
    // gõ tìm: replace
    act(() => out.url.setQ('a'))
    act(() => out.url.setQ('ab'))
    await act(() => router.navigate(-1).catch(() => undefined))
    expect(out.search).not.toBe('?q=a')
  })
  it('clamp về trang cuối bằng replace, giữ nguyên khi hợp lệ', async () => {
    const { out, router } = setup('/?page=9')
    act(() => out.url.clampTo(126))
    expect(out.search).toBe('?page=7')
    act(() => out.url.clampTo(126))
    expect(out.search).toBe('?page=7')
    await act(() => router.navigate(-1).catch(() => undefined))
    expect(out.search).not.toBe('?page=9')
  })
  it('khoảng ngày sai trên URL bị bỏ; setRange sai không ghi lên URL; xóa bộ lọc giữ sort và cỡ trang', () => {
    const { out } = setup('/?from=2026-11-10&to=2026-11-01&sort=name:asc&pageSize=50&q=x&status=active')
    expect(out.url.state.from).toBeNull()
    expect(out.url.state.to).toBeNull()
    act(() => out.url.setRange('2026-11-10', '2026-11-01'))
    expect(out.search).toBe('?from=2026-11-10&to=2026-11-01&sort=name:asc&pageSize=50&q=x&status=active')
    expect(out.url.state.from).toBeNull()
    act(() => out.url.setRange(null, '2999-01-01'))
    expect(out.url.state.to).toBeNull()
    act(() => out.url.clearFilters())
    expect(out.search).toBe('?sort=name%3Aasc&pageSize=50')
    expect(out.url.hasFilters).toBe(false)
  })
  it('setRange hợp lệ ghi lên URL và về trang 1', () => {
    const { out } = setup('/?page=3')
    act(() => out.url.setRange('2026-11-01', '2026-11-10'))
    expect(out.search).toBe('?from=2026-11-01&to=2026-11-10')
  })
  it('giữ nguyên khóa lạ không thuộc bảng', () => {
    const { out } = setup('/?tab=info')
    act(() => out.url.setSelect('status', 'active'))
    expect(out.search).toContain('tab=info')
  })
})


describe('kỳ nhanh (period)', () => {
  const periodSchema: TableUrlSchema = { ...schema, period: true }
  const parseP = (qs: string) => parseTableState(new URLSearchParams(qs), periodSchema)

  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-03T05:00:00Z') }))
  afterEach(() => vi.useRealTimers())

  function setupP(url: string) {
    const out = {} as { url: TableUrl; search: string }
    function Probe() {
      const u = useTableUrlState(periodSchema)
      Object.assign(out, { url: u, search: useLocation().search })
      return null
    }
    const router = createMemoryRouter([{ path: '/', element: <Probe /> }], { initialEntries: [url] })
    render(<RouterProvider router={router} />)
    return { out, router }
  }

  it('kỳ chỉ đứng khi khoảng ngày khớp kỳ tính từ hôm nay; lệch thì bỏ kỳ nhưng giữ ngày', () => {
    expect(parseP('period=week&from=2026-11-27&to=2026-12-03').period).toBe('week')
    const stale = parseP('period=week&from=2026-11-20&to=2026-11-26')
    expect(stale.period).toBeNull()
    expect([stale.from, stale.to]).toEqual(['2026-11-20', '2026-11-26'])
    expect(parseP('period=week').period).toBeNull()
    expect(parseP('period=decade&from=2026-12-03&to=2026-12-03').period).toBeNull()
  })

  it('schema không bật period thì bỏ qua khóa period', () => {
    expect(parse('period=day&from=2026-12-03&to=2026-12-03').period).toBeNull()
  })

  it('setPeriod đặt khoảng ngày theo giờ Việt Nam, ghi period lên URL, về trang 1', () => {
    const { out } = setupP('/?page=3')
    act(() => out.url.setPeriod('month'))
    expect(out.search).toBe('?from=2026-11-04&to=2026-12-03&period=month')
    expect(out.url.state.period).toBe('month')
    act(() => out.url.setPeriod('day'))
    expect(out.search).toBe('?from=2026-12-03&to=2026-12-03&period=day')
  })

  it('đổi bộ lọc khác không làm mất kỳ', () => {
    const { out } = setupP('/?period=week&from=2026-11-27&to=2026-12-03')
    act(() => out.url.setSelect('status', 'active'))
    expect(out.url.state.period).toBe('week')
    expect(out.search).toContain('period=week')
  })

  it('Admin sửa ngày bằng tay thì bỏ chọn kỳ; ngày vẫn là ngày vừa nhập', () => {
    const { out } = setupP('/?period=week&from=2026-11-27&to=2026-12-03')
    act(() => out.url.setRange('2026-11-27', '2026-12-02'))
    expect(out.url.state.period).toBeNull()
    expect(out.search).toBe('?from=2026-11-27&to=2026-12-02')
  })

  it('bấm lại kỳ đang chọn (setPeriod null) bỏ kỳ và xóa khoảng ngày; Xóa bộ lọc bỏ cả kỳ', () => {
    const { out } = setupP('/?period=year&from=2025-12-04&to=2026-12-03&q=x')
    act(() => out.url.setPeriod(null))
    expect(out.search).toBe('?q=x')
    act(() => out.url.setPeriod('week'))
    act(() => out.url.clearFilters())
    expect(out.search).toBe('')
    expect(out.url.state.period).toBeNull()
    expect(out.url.hasFilters).toBe(false)
  })

  it('kỳ nằm trên URL: Back khôi phục kỳ trước đó', async () => {
    const { out, router } = setupP('/')
    act(() => out.url.setPeriod('week'))
    act(() => out.url.setPeriod('month'))
    await act(() => router.navigate(-1))
    expect(out.url.state.period).toBe('week')
  })
})

describe('parseTableState: bộ lọc có giá trị động (RegExp)', () => {
  const dynamic: TableUrlSchema = { selects: { adminId: /^[0-9a-f-]{36}$/, status: ['active'] } }
  const parseD = (qs: string) => parseTableState(new URLSearchParams(qs), dynamic)

  it('giá trị khớp RegExp được giữ, không khớp bị bỏ như giá trị sai khác', () => {
    expect(parseD('adminId=ad000000-0000-4000-8000-000000000001').selects.adminId).toBe('ad000000-0000-4000-8000-000000000001')
    expect(parseD('adminId=abc').selects.adminId).toBeNull()
    expect(parseD('').selects.adminId).toBeNull()
  })
  it('danh sách đóng vẫn hoạt động cùng RegExp', () => {
    expect(parseD('status=active').selects.status).toBe('active')
    expect(parseD('status=khac').selects.status).toBeNull()
  })
})
