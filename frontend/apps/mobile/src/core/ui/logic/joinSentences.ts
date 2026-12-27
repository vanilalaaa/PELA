const ENDS_WITH_PUNCTUATION = /[.!?…:]$/;

/**
 * Ghép các câu thành một nhãn đọc màn hình: bỏ phần rỗng, chỉ thêm dấu chấm khi câu trước chưa có dấu kết câu (tránh
 * "bị đình chỉ.. Lý do").
 */
export function joinSentences(parts: readonly (string | null | undefined | false)[]): string {
  return parts
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter((p) => p.length > 0)
    .reduce((out, p) => (out === '' ? p : `${out}${ENDS_WITH_PUNCTUATION.test(out) ? ' ' : '. '}${p}`), '');
}
