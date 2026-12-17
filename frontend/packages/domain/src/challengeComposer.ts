/**
 * Chọn từ cho Daily / Weekly Challenge theo luật (UC-21, UC-22, Challenge.Generate.DueList/Size, BR-6, BR-9, BR-26).
 * Dùng chung với Java `com.pela.shared.domain.generator.ChallengeComposer`; test vector:
 * `@pela/fixtures/challenge-compose-cases.json`. Kết quả đưa vào `generateItems` với cùng seed.
 *
 * - Daily: lấy thẻ đến hạn theo đúng thứ tự SM2.DueList (needs_reinforcement → yếu → quá hạn lâu); thiếu thì bù bằng
 *   từ mới (UC-21 E1) xáo theo seed.
 * - Weekly: thẻ đến hạn → thẻ khác trong review pool (xáo theo seed) → từ đã học trong Lesson nhưng chưa vào pool
 *   (K9, xáo theo seed, nguồn `new_vocab`) → vẫn thiếu thì lặp lại từ đã chọn theo thứ tự, mỗi từ tối đa 2 lần (bộ sinh
 *   câu đổi dạng câu cho lần thứ hai); không bù bằng từ mới chưa học. Số từ khác nhau dưới `challenge.weekly.min_words`
 *   thì người gọi phát Daily thay cho Weekly (K9, ADR 0008).
 */
import { createMulberry32, shuffleWithRng } from './prng';

export type ChallengeMode = 'daily' | 'weekly';
export type ChallengeSource = 'due_review' | 'weak' | 'new_vocab';

export interface DueVocabInput {
  vocabId: string;
  /** BR-6 yếu hoặc BR-26 cần củng cố. */
  weak: boolean;
}

export interface ComposeInput {
  seed: number;
  size: number;
  mode: ChallengeMode;
  /** Theo thứ tự SM2.DueList. */
  due: readonly DueVocabInput[];
  /** Weekly: thẻ khác trong review pool (chưa đến hạn). */
  otherPool: readonly string[];
  /** Daily: từ mới ứng viên (chưa ở review pool). */
  newVocab: readonly string[];
  /** Weekly (K9): từ đã học trong Lesson nhưng chưa vào review pool. */
  learnedVocab?: readonly string[];
}

/** K9: số từ khác nhau của bộ đã chọn (để quyết định Weekly hay chuyển Daily). */
export function distinctVocabCount(targets: readonly ComposedTarget[]): number {
  return new Set(targets.map((t) => t.vocabId)).size;
}

export interface ComposedTarget {
  vocabId: string;
  source: ChallengeSource;
}

export function composeChallenge(input: ComposeInput): ComposedTarget[] {
  const size = Math.max(0, input.size | 0);
  const rng = createMulberry32(input.seed);
  const out: ComposedTarget[] = [];
  const chosen = new Set<string>();

  for (const d of input.due) {
    if (out.length >= size) break;
    if (chosen.has(d.vocabId)) continue;
    chosen.add(d.vocabId);
    out.push({ vocabId: d.vocabId, source: d.weak ? 'weak' : 'due_review' });
  }

  if (input.mode === 'daily') {
    const fresh = shuffleWithRng(
      input.newVocab.filter((v) => !chosen.has(v)),
      rng,
    );
    for (const v of fresh) {
      if (out.length >= size) break;
      if (chosen.has(v)) continue;
      chosen.add(v);
      out.push({ vocabId: v, source: 'new_vocab' });
    }
    return out;
  }

  const extra = shuffleWithRng(
    input.otherPool.filter((v) => !chosen.has(v)),
    rng,
  );
  for (const v of extra) {
    if (out.length >= size) break;
    if (chosen.has(v)) continue;
    chosen.add(v);
    out.push({ vocabId: v, source: 'due_review' });
  }
  const learned = shuffleWithRng(
    (input.learnedVocab ?? []).filter((v) => !chosen.has(v)),
    rng,
  );
  for (const v of learned) {
    if (out.length >= size) break;
    if (chosen.has(v)) continue;
    chosen.add(v);
    out.push({ vocabId: v, source: 'new_vocab' });
  }
  const firstPass = [...out];
  for (const t of firstPass) {
    if (out.length >= size) break;
    out.push({ vocabId: t.vocabId, source: t.source });
  }
  return out;
}
