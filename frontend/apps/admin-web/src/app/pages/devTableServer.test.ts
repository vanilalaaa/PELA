import { describe, expect, it } from 'vitest'
import { lastPageOf } from '@/core/ui/data-table/pageMath'
import { DEMO_ROWS, queryDemo, type DemoQuery } from './devTableServer'

const base: DemoQuery = { q: '', status: null, from: null, to: null, sort: null, page: 1, pageSize: 20, mode: 'ok', delayMs: 0 }

describe('queryDemo (server giả lập)', () => {
  it('kho 126 dòng; trang cuối có 6 dòng và khớp tổng', async () => {
    expect(DEMO_ROWS).toHaveLength(126)
    const first = await queryDemo(base)
    expect(first.total).toBe(126)
    const lastPage = lastPageOf(first.total, 20)
    expect(lastPage).toBe(7)
    expect((await queryDemo({ ...base, page: lastPage })).rows).toHaveLength(6)
    expect((await queryDemo({ ...base, page: 8 })).rows).toHaveLength(0)
  })
  it('tìm không phân biệt dấu; lọc trạng thái; tổng theo bộ lọc', async () => {
    const withAccent = await queryDemo({ ...base, q: 'Đặng' })
    const without = await queryDemo({ ...base, q: 'dang' })
    expect(withAccent.total).toBeGreaterThan(0)
    expect(without.total).toBe(withAccent.total)
    const suspended = await queryDemo({ ...base, status: 'suspended' })
    expect(suspended.rows.every((r) => r.status === 'suspended')).toBe(true)
    expect(suspended.total).toBe(DEMO_ROWS.filter((r) => r.status === 'suspended').length)
  })
  it('khoảng ngày bao trọn ngày cuối', async () => {
    const day = DEMO_ROWS[0]!.createdAt.slice(0, 10)
    const res = await queryDemo({ ...base, from: day, to: day })
    expect(res.rows.some((r) => r.id === DEMO_ROWS[0]!.id)).toBe(true)
  })
  it('sắp xếp tăng/giảm', async () => {
    const asc = await queryDemo({ ...base, sort: { field: 'name', dir: 'asc' } })
    const desc = await queryDemo({ ...base, sort: { field: 'name', dir: 'desc' } })
    expect(asc.rows[0]!.name.localeCompare(desc.rows[0]!.name, 'vi')).toBeLessThanOrEqual(0)
  })
  it('chế độ giả lỗi và giả rỗng', async () => {
    await expect(queryDemo({ ...base, mode: 'error' })).rejects.toThrow()
    expect(await queryDemo({ ...base, mode: 'empty' })).toEqual({ rows: [], total: 0 })
  })
})
