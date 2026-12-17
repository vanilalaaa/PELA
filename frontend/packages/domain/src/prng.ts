/**
 * Bộ sinh số giả ngẫu nhiên có hạt giống (seeded PRNG) và xáo trộn tất định dùng chung giữa
 * TypeScript (`@pela/domain`) và Java (`com.pela.shared.domain.generator.Mulberry32`).
 *
 * Quy ước để hai phía cho kết quả bit-for-bit giống hệt:
 * - Hạt giống là số nguyên 32-bit có dấu (`seed | 0` trong JS, `int` trong Java).
 * - Chuỗi bất kỳ đổi sang hạt giống qua FNV-1a 32-bit trên mã UTF-16 (`charCodeAt` / `charAt`).
 * - PRNG: Mulberry32 trên số nguyên 32-bit (`Math.imul`, `| 0`, `>>> 0`).
 * - `nextInt(bound)` dùng phép nhân điểm tĩnh `floor((u32 * bound) / 2^32)` với `1 <= bound <= 2^20`,
 *   nằm gọn trong `Number.MAX_SAFE_INTEGER` nên khớp tuyệt đối với `(int) ((u32 * (long) bound) >>> 32)` ở Java.
 * - Xáo trộn mảng: Fisher–Yates từ cuối về đầu (`i = length - 1 .. 1`).
 */

const MAX_BOUND = 0x100000;
const TWO_POW_32 = 4294967296;

export interface SeededRng {
  /** Số nguyên không dấu 32-bit trong đoạn `[0, 2^32 - 1]`. */
  nextUint32(): number;
  /** Số nguyên trong đoạn `[0, bound - 1]`, với `1 <= bound <= 1_048_576`. */
  nextInt(bound: number): number;
}

/** Băm chuỗi sang số nguyên 32-bit có dấu bằng FNV-1a trên UTF-16 code units. */
export function fnv1a32(text: string): number {
  let h = 0x811c9dc5 | 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h | 0;
}

/** Tạo bộ sinh số giả ngẫu nhiên Mulberry32 từ hạt giống 32-bit. */
export function createMulberry32(seed: number): SeededRng {
  let state = seed | 0;

  function nextUint32(): number {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  }

  function nextInt(bound: number): number {
    if (!Number.isInteger(bound) || bound < 1 || bound > MAX_BOUND) {
      throw new RangeError(`bound must be an integer in [1, ${MAX_BOUND}], got ${bound}`);
    }
    const u = nextUint32();
    return Math.floor((u * bound) / TWO_POW_32);
  }

  return { nextUint32, nextInt };
}

/** Xáo trộn mảng theo Fisher–Yates (Durstenfeld) từ cuối về đầu, trả mảng mới. */
export function shuffleWithRng<T>(items: readonly T[], rng: SeededRng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i >= 1; i--) {
    const j = rng.nextInt(i + 1);
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

/** So sánh chuỗi theo mã UTF-16 (không phụ thuộc locale hệ điều hành, khớp `String.compareTo` của Java). */
export function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Sinh UUID dạng v4 tất định từ `(seed, position)` bằng luồng PRNG độc lập, không ảnh hưởng luồng sinh câu hỏi. */
export function deterministicQuestionId(seed: number, position: number): string {
  const subSeed = (seed ^ Math.imul(position | 0, 0x9e3779b9)) | 0;
  const rng = createMulberry32(subSeed);
  const a = rng.nextUint32();
  const b = rng.nextUint32();
  const c = rng.nextUint32();
  const d = rng.nextUint32();

  const bMod = ((b & 0xffff0fff) | 0x00004000) >>> 0;
  const cMod = ((c & 0x3fffffff) | 0x80000000) >>> 0;

  const hex8 = (n: number) => n.toString(16).padStart(8, '0');
  const hA = hex8(a);
  const hB = hex8(bMod);
  const hC = hex8(cMod);
  const hD = hex8(d);

  return `${hA}-${hB.slice(0, 4)}-${hB.slice(4, 8)}-${hC.slice(0, 4)}-${hC.slice(4, 8)}${hD}`;
}
