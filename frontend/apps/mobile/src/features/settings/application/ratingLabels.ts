/** Nhãn cảm xúc theo số sao đánh giá (UC-28), khóa i18n `settings.rating.label.<n>`. */
export const RATING_STAR_COUNT = 5;

/** Ô góp ý chỉ mời nhập khi chưa đủ 5 sao (Figma 49: 2 sao có ô góp ý, 5 sao không); vẫn tùy chọn. */
export function ratingAsksForComment(stars: number): boolean {
  return Number.isInteger(stars) && stars >= 1 && stars < RATING_STAR_COUNT;
}

export function ratingLabelKey(stars: number): string | null {
  return Number.isInteger(stars) && stars >= 1 && stars <= RATING_STAR_COUNT ? `settings.rating.label.${stars}` : null;
}
