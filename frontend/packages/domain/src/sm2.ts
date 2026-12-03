/**
 * Thuật toán SM-2 cho ôn tập từ vựng (SRS 3.7.2 SM2.Update, BR-3, BR-4, BR-26, AS-10, AS-13).
 * Server là trọng tài (BR-23); bản TS này dùng để hiển thị offline và phải khớp
 * với backend Java (`com.pela.srs.domain.Sm2Calculator`) qua test vector `@pela/fixtures/sm2-cases.json`.
 */

export interface Sm2State {
  easinessFactor: number;
  repetitions: number;
  intervalDays: number;
  consecutiveFailures: number;
  needsReinforcement: boolean;
  errorCount: number;
}

export interface Sm2Review {
  correct: boolean;
}

/** Tham số SM-2. Giá trị chính thức đọc từ system_setting (srs.*); SM2_DEFAULTS là mặc định để test. */
export interface Sm2Params {
  initialEasinessFactor: number;
  minEasinessFactor: number;
  qualityCorrect: number;
  qualityWrong: number;
  failuresBeforeReinforcement: number;
  firstIntervalsDays: readonly [number, number];
  weakGraduationEasinessFactor: number;
  weakErrorCount: number;
}

export const SM2_DEFAULTS: Sm2Params = {
  initialEasinessFactor: 2.5,
  minEasinessFactor: 1.3,
  qualityCorrect: 5,
  qualityWrong: 2,
  failuresBeforeReinforcement: 3,
  firstIntervalsDays: [1, 6],
  weakGraduationEasinessFactor: 2.18,
  weakErrorCount: 2,
};

/** EF lưu numeric(4,2): làm tròn 2 chữ số (half-up) sau mỗi lần cập nhật, giống Java. */
export function roundEf(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Thẻ mới khi vào pool. */
export function initialState(params: Sm2Params = SM2_DEFAULTS): Sm2State {
  return {
    easinessFactor: params.initialEasinessFactor,
    repetitions: 0,
    intervalDays: 0,
    consecutiveFailures: 0,
    needsReinforcement: false,
    errorCount: 0,
  };
}

/** SM2.Update + BR-26. Chỉ gọi cho thẻ trong review pool (BR-3). */
export function applyReview(state: Sm2State, review: Sm2Review, params: Sm2Params = SM2_DEFAULTS): Sm2State {
  const q = review.correct ? params.qualityCorrect : params.qualityWrong; // AS-10
  const d = 5 - q;
  let ef = roundEf(state.easinessFactor + (0.1 - d * (0.08 + d * 0.02)));
  if (ef < params.minEasinessFactor) ef = params.minEasinessFactor; // BR-4

  if (q < 3) {
    const failures = state.consecutiveFailures + 1;
    const reinforce = failures >= params.failuresBeforeReinforcement;
    return {
      easinessFactor: reinforce ? params.minEasinessFactor : ef, // BR-26 (a)
      repetitions: 0,
      intervalDays: 1, // lapse; BR-26 (b)
      consecutiveFailures: failures,
      needsReinforcement: state.needsReinforcement || reinforce, // BR-26 (c)
      errorCount: state.errorCount + 1,
    };
  }

  let interval: number;
  if (state.repetitions === 0) interval = params.firstIntervalsDays[0];
  else if (state.repetitions === 1) interval = params.firstIntervalsDays[1];
  else interval = Math.round(state.intervalDays * ef);
  return {
    easinessFactor: ef,
    repetitions: state.repetitions + 1,
    intervalDays: interval,
    consecutiveFailures: 0, // BR-26 (d): một lần đúng xoá cờ
    needsReinforcement: false,
    errorCount: state.errorCount,
  };
}

/** AS-13, BR-6, BR-20: EF khi tốt nghiệp Topic; error_count ≥ ngưỡng → EF của từ yếu. */
export function graduationEasinessFactor(errorCount: number, params: Sm2Params = SM2_DEFAULTS): number {
  return errorCount >= params.weakErrorCount ? params.weakGraduationEasinessFactor : params.initialEasinessFactor;
}

/**
 * BR-6 (thẻ trong pool): yếu khi lần ôn gần nhất sai, hoặc chưa ôn lần nào và errorCount ≥ weakErrorCount
 * (nhãn yếu lúc tốt nghiệp hết sau lần ôn đầu tiên). `reviewed` = last_reviewed_at khác null.
 */
export function isWeak(state: Sm2State, reviewed: boolean, params: Sm2Params = SM2_DEFAULTS): boolean {
  return state.consecutiveFailures > 0 || (!reviewed && state.errorCount >= params.weakErrorCount);
}

/**
 * next_review_date = ngày LOCAL của learner lúc trả lời + interval_days.
 * `localDate` dạng YYYY-MM-DD (đã quy đổi sang múi giờ learner); trả cùng định dạng.
 */
export function nextReviewDate(localDate: string, intervalDays: number): string {
  const [y, m, d] = localDate.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d + intervalDays));
  return date.toISOString().slice(0, 10);
}
