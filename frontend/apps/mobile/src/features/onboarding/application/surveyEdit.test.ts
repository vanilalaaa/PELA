import { describe, expect, it } from 'vitest';
import { editedSurveyAnswers, isSurveyEdited, saveSurveyEdit, surveyEditForm, type SurveyEditSaveDeps } from './surveyEdit';
import type { SurveyAnswers } from './types';

const SAVED: SurveyAnswers = {
  occupation: 'university',
  occupationOther: null,
  learningGoals: ['school', 'travel'],
  interests: ['food', 'music'],
  dailyGoalMinutes: 20,
  selfAssessedLevel: 'B1',
};

describe('Hồ sơ học tập: điền sẵn câu trả lời đã lưu (Onboarding.Profile.Store)', () => {
  it('điền sẵn 4 câu sửa được, ẩn câu tự đánh giá nhưng giữ giá trị đã lưu', () => {
    const form = surveyEditForm(SAVED);
    expect(form.steps).toEqual([0, 1, 2, 3]);
    expect(form.initial).toMatchObject({ step: 0, occupation: 'university', occupationOther: '', learningGoals: ['school', 'travel'], interests: ['food', 'music'], dailyGoalMinutes: 20, selfAssessedLevel: 'B1' });
  });

  it('tài khoản chưa có câu tự đánh giá: hiện thêm câu 5', () => {
    expect(surveyEditForm({ ...SAVED, selfAssessedLevel: null }).steps).toEqual([0, 1, 2, 3, 4]);
  });

  it('chưa khảo sát hoặc dữ liệu sai khuôn: form trống, bỏ giá trị lạ', () => {
    expect(surveyEditForm(null).initial).toMatchObject({ occupation: null, learningGoals: [], dailyGoalMinutes: null });
    const odd = surveyEditForm({ ...SAVED, interests: ['food', 'chess'], dailyGoalMinutes: 15, learningGoals: ['school', 'travel', 'work', 'certificate'] });
    expect(odd.initial.interests).toEqual(['food']);
    expect(odd.initial.dailyGoalMinutes).toBeNull();
    expect(odd.initial.learningGoals).toHaveLength(3);
  });
});

describe('Hồ sơ học tập: câu trả lời gửi lại', () => {
  it('đổi mục tiêu 20 → 10 phút: gửi đủ câu, câu tự đánh giá giữ nguyên', () => {
    const form = surveyEditForm(SAVED);
    expect(editedSurveyAnswers(form, { ...form.initial, dailyGoalMinutes: 10 })).toEqual({ ...SAVED, dailyGoalMinutes: 10 });
  });

  it('còn câu chưa hợp lệ (bỏ hết chủ đề, câu 5 chưa chọn khi phải hiện) thì chưa gửi được', () => {
    const form = surveyEditForm(SAVED);
    expect(editedSurveyAnswers(form, { ...form.initial, interests: [] })).toBeNull();
    const legacy = surveyEditForm({ ...SAVED, selfAssessedLevel: null });
    expect(editedSurveyAnswers(legacy, legacy.initial)).toBeNull();
    expect(editedSurveyAnswers(legacy, { ...legacy.initial, selfAssessedLevel: 'A2' })?.selfAssessedLevel).toBe('A2');
  });

  it('đã sửa hay chưa: không tính thứ tự chọn, khoảng trắng ở ô "Khác"', () => {
    const { initial } = surveyEditForm({ ...SAVED, occupation: 'other', occupationOther: 'Freelancer' });
    expect(isSurveyEdited(initial, { ...initial, learningGoals: ['travel', 'school'] })).toBe(false);
    expect(isSurveyEdited(initial, { ...initial, occupationOther: ' Freelancer ' })).toBe(false);
    expect(isSurveyEdited(initial, { ...initial, interests: ['food'] })).toBe(true);
    expect(isSurveyEdited(initial, { ...initial, dailyGoalMinutes: 10 })).toBe(true);
    expect(isSurveyEdited(initial, { ...initial, occupationOther: 'Designer' })).toBe(true);
  });
});

describe('Hồ sơ học tập: sau khi lưu', () => {
  function deps(fail?: 'submit' | 'local') {
    const calls: string[] = [];
    const d: SurveyEditSaveDeps = {
      async submit(a) {
        calls.push(`submit:${a.dailyGoalMinutes}`);
        if (fail === 'submit') throw new Error('submit');
      },
      async setLocalDailyGoal(m) {
        calls.push(`local:${m}`);
        if (fail === 'local') throw new Error('local');
      },
      requestPull: () => void calls.push('pull'),
      markChanged: () => void calls.push('changed'),
    };
    return { d, calls };
  }
  const answers = { ...SAVED, dailyGoalMinutes: 10 as const };

  it('gửi xong mới ghi mục tiêu vào config trên máy, kéo đồng bộ một lần, đánh dấu dữ liệu đổi', async () => {
    const { d, calls } = deps();
    await saveSurveyEdit(d, answers);
    expect(calls).toEqual(['submit:10', 'local:10', 'pull', 'changed']);
  });

  it('gửi lỗi: không đụng máy, ném lỗi cho màn báo', async () => {
    const { d, calls } = deps('submit');
    await expect(saveSurveyEdit(d, answers)).rejects.toThrow('submit');
    expect(calls).toEqual(['submit:10']);
  });

  it('ghi config trên máy lỗi: vẫn tính là đã lưu, vẫn kéo đồng bộ', async () => {
    const { d, calls } = deps('local');
    await saveSurveyEdit(d, answers);
    expect(calls).toEqual(['submit:10', 'local:10', 'pull', 'changed']);
  });
});
