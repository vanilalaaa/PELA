/** Trạng thái tối thiểu của lần tải đang chạy cho kỳ vừa chọn (không phụ thuộc thư viện truy vấn). */
export interface FetchState {
  isFetching: boolean
  isError: boolean
}

/**
 * Kỳ dùng cho từng phần giao diện khi đổi kỳ mà vẫn giữ số liệu kỳ cũ (Dashboard, Đánh giá app).
 * Nhãn (khoảng ngày, "so với …", trục, tooltip) luôn theo kỳ của dữ liệu đang hiện, không theo kỳ vừa chọn,
 * để không ghép nhãn kỳ mới với số liệu kỳ cũ.
 */
export interface PeriodView<R extends string> {
  /** Kỳ của dữ liệu đang hiện; null khi chưa có dữ liệu nào. */
  labelRange: R | null
  /** Kỳ vừa chọn đang tải trong khi vẫn hiện dữ liệu kỳ cũ (nút kỳ báo đang tải, dữ liệu cũ làm mờ). */
  pendingRange: R | null
  /** Kỳ vừa chọn tải lỗi trong khi vẫn giữ dữ liệu kỳ cũ (chỉ khung biểu đồ báo lỗi). */
  failedRange: R | null
}

export function periodView<R extends string>(selected: R, shownRange: R | null, state: FetchState): PeriodView<R> {
  const stale = shownRange !== null && shownRange !== selected
  return {
    labelRange: shownRange,
    pendingRange: stale && state.isFetching ? selected : null,
    failedRange: stale && state.isError && !state.isFetching ? selected : null,
  }
}

/**
 * Phần nào của Đánh giá app báo lỗi khi lần tải hiện tại hỏng. Một endpoint trả cả tổng hợp, xu hướng và danh sách:
 * - chưa có dữ liệu nào: cả trang (`all`);
 * - lỗi khi đổi kỳ: chỉ khung biểu đồ (`trend`), tổng hợp và bảng giữ dữ liệu cũ (không phụ thuộc kỳ);
 * - lỗi khi đổi trang hoặc bộ lọc: chỉ khung bảng (`list`), tổng hợp và biểu đồ giữ dữ liệu cũ.
 */
export type RatingsFailure = 'none' | 'all' | 'trend' | 'list'

export function ratingsFailure<R extends string>(selected: R, shownRange: R | null, state: FetchState): RatingsFailure {
  if (!state.isError || state.isFetching) return 'none'
  if (shownRange === null) return 'all'
  return shownRange === selected ? 'list' : 'trend'
}
