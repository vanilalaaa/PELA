import type { CefrLevel } from '../../../domain/types';

/** Bậc huy chương theo CEFR (FLOW-16: 6 tên bậc ứng A1–C2). */
export const TIER = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 } as const satisfies Record<CefrLevel, number>;
