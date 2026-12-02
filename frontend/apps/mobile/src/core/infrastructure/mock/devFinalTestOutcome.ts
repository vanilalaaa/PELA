import { create } from 'zustand';

/** Kết quả mock Final Test, chọn ở DevUiKit (chỉ bản dev): chấm theo đáp án thật, hoặc ép đạt / trượt. */
export type FinalTestOutcomeMode = 'graded' | 'pass' | 'fail';
export const FINAL_TEST_OUTCOME_MODES: readonly FinalTestOutcomeMode[] = ['graded', 'pass', 'fail'];

export const useDevFinalTestOutcome = create<{ mode: FinalTestOutcomeMode; setMode: (m: FinalTestOutcomeMode) => void }>((set) => ({
  mode: 'graded',
  setMode: (mode) => set({ mode }),
}));
