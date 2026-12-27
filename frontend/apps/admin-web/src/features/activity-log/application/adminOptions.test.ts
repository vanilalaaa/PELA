import { describe, expect, it } from 'vitest'
import { filterAdminOptions } from './adminOptions'

const options = [
  { adminId: '1', fullName: 'Nguyen Van Khoa', email: 'khoa@pela.vn' },
  { adminId: '2', fullName: 'Đỗ Thanh Tâm', email: null },
  { adminId: '3', fullName: 'Lê Mai Phương', email: 'phuong@pela.vn' },
]

describe('filterAdminOptions', () => {
  it('bỏ dấu và hoa thường ở cả hai phía, đ = d', () => {
    expect(filterAdminOptions(options, 'do thanh').map((o) => o.adminId)).toEqual(['2'])
    expect(filterAdminOptions(options, 'LE MAI').map((o) => o.adminId)).toEqual(['3'])
    expect(filterAdminOptions(options, 'phương').map((o) => o.adminId)).toEqual(['3'])
  })
  it('tìm được theo email', () => {
    expect(filterAdminOptions(options, 'khoa@').map((o) => o.adminId)).toEqual(['1'])
  })
  it('không khớp thì rỗng; rỗng hoặc toàn khoảng trắng thì giữ nguyên danh sách', () => {
    expect(filterAdminOptions(options, 'nguyen van z')).toEqual([])
    expect(filterAdminOptions(options, '  ')).toHaveLength(3)
  })
})
