import { describe, expect, it } from 'vitest'
import { periodView, ratingsFailure } from './periodView'
import type { DashboardRange, RatingRange } from './types'

const idle = { isFetching: false, isError: false }
const fetching = { isFetching: true, isError: false }
const failed = { isFetching: false, isError: true }
const retrying = { isFetching: true, isError: true }

describe('periodView (Dashboard)', () => {
  it('đổi Tuần → Năm: trong lúc tải nhãn vẫn theo Tuần, nút Năm báo đang tải; tải xong mới theo Năm', () => {
    expect(periodView<DashboardRange>('year', 'week', fetching)).toEqual({ labelRange: 'week', pendingRange: 'year', failedRange: null })
    expect(periodView<DashboardRange>('year', 'year', idle)).toEqual({ labelRange: 'year', pendingRange: null, failedRange: null })
  })

  it('đổi Tháng → Năm rồi lỗi giữa chừng: nhãn giữ Tháng, kỳ Năm báo lỗi; thử lại thì báo đang tải', () => {
    expect(periodView<DashboardRange>('year', 'month', failed)).toEqual({ labelRange: 'month', pendingRange: null, failedRange: 'year' })
    expect(periodView<DashboardRange>('year', 'month', retrying)).toEqual({ labelRange: 'month', pendingRange: 'year', failedRange: null })
  })

  it('làm mới cùng kỳ không tính là đổi kỳ; chưa có dữ liệu thì không có nhãn', () => {
    expect(periodView<DashboardRange>('week', 'week', fetching)).toEqual({ labelRange: 'week', pendingRange: null, failedRange: null })
    expect(periodView<DashboardRange>('week', null, fetching)).toEqual({ labelRange: null, pendingRange: null, failedRange: null })
  })
})

describe('periodView và ratingsFailure (Đánh giá app)', () => {
  it('đổi Tuần → Năm: nhãn trục và tooltip theo kỳ của dữ liệu xu hướng (Tuần) tới khi tải xong', () => {
    expect(periodView<RatingRange>('year', 'week', fetching)).toEqual({ labelRange: 'week', pendingRange: 'year', failedRange: null })
    expect(ratingsFailure<RatingRange>('year', 'week', fetching)).toBe('none')
  })

  it('đổi Tháng → Năm lỗi giữa chừng: chỉ khung biểu đồ lỗi, nhãn giữ Tháng', () => {
    expect(periodView<RatingRange>('year', 'month', failed).labelRange).toBe('month')
    expect(ratingsFailure<RatingRange>('year', 'month', failed)).toBe('trend')
  })

  it('cùng kỳ mà lỗi (đổi trang, lọc số sao): chỉ khung bảng lỗi', () => {
    expect(ratingsFailure<RatingRange>('month', 'month', failed)).toBe('list')
  })

  it('chưa có dữ liệu nào mà lỗi: cả trang; đang thử lại hoặc không lỗi: không báo', () => {
    expect(ratingsFailure<RatingRange>('month', null, failed)).toBe('all')
    expect(ratingsFailure<RatingRange>('year', 'month', retrying)).toBe('none')
    expect(ratingsFailure<RatingRange>('month', 'month', idle)).toBe('none')
  })
})
