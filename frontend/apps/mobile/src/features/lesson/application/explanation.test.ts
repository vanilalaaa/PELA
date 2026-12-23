import { describe, expect, it } from 'vitest';
import { lessonExplanation, type LessonWordInfo } from './explanation';

const INFO: LessonWordInfo = {
  word: 'travel',
  meaning: 'du lich',
  partOfSpeech: 'verb',
  ipa: 'ˈtræv.əl',
  exampleSentence: 'I travel to Hue every summer.',
  exampleMeaning: 'Moi he toi di Hue.',
};
const keys = (lines: { key: string }[]) => lines.map((l) => l.key);

describe('lessonExplanation', () => {
  it('mcq từ → nghĩa: đúng thì một câu nghĩa; sai thì nhắc lựa chọn của người học', () => {
    const q = { type: 'mcq' as const, correctAnswer: 'du lich', wordInfo: INFO };
    expect(lessonExplanation(q, true)[0]).toEqual({ key: 'wordToMeaning', params: { word: 'travel', meaning: 'du lich' } });
    expect(lessonExplanation(q, false, 'an uong')[0]).toEqual({ key: 'wordToMeaningWrong', params: { word: 'travel', meaning: 'du lich', chosen: 'an uong' } });
  });

  it('mcq nghĩa → từ (đáp án là từ, so không phân biệt hoa thường)', () => {
    const q = { type: 'mcq' as const, correctAnswer: 'Travel', wordInfo: INFO };
    expect(keys(lessonExplanation(q, true)).slice(0, 1)).toEqual(['meaningToWord']);
    expect(lessonExplanation(q, false, 'trip')[0]).toMatchObject({ key: 'meaningToWordWrong', params: { chosen: 'trip' } });
  });

  it('fill_blank: câu ví dụ là câu đầy đủ, kèm nghĩa câu', () => {
    const q = { type: 'fill_blank' as const, correctAnswer: 'travel', wordInfo: INFO };
    expect(keys(lessonExplanation(q, true))).toEqual(['fillBlank', 'detail', 'fullSentenceWithMeaning']);
    expect(lessonExplanation(q, false, 'swim')[0]).toMatchObject({ key: 'fillBlankWrong', params: { chosen: 'swim' } });
  });

  it('spelling: không nhắc chữ đã ghép (đáp án đúng đã hiện riêng)', () => {
    const q = { type: 'spelling' as const, correctAnswer: 'travel', wordInfo: INFO };
    expect(lessonExplanation(q, false, 'travle')[0]).toEqual({ key: 'spelling', params: { word: 'travel', meaning: 'du lich' } });
  });

  it('listen_choose: đúng và sai', () => {
    const q = { type: 'listen_choose' as const, correctAnswer: 'travel', wordInfo: INFO };
    expect(keys(lessonExplanation(q, true))).toEqual(['listen', 'detail', 'exampleWithMeaning']);
    expect(lessonExplanation(q, false, 'trouble')[0]).toMatchObject({ key: 'listenWrong', params: { chosen: 'trouble' } });
  });

  it('phần chi tiết: phiên âm bọc một cặp /…/, loại từ; thiếu phần nào bỏ phần đó', () => {
    const q = { type: 'mcq' as const, correctAnswer: 'du lich', wordInfo: INFO };
    expect(lessonExplanation(q, true)[1]).toEqual({ key: 'detail', params: { word: 'travel', extra: '/ˈtræv.əl/ · verb' } });
    const slashed = lessonExplanation({ ...q, wordInfo: { ...INFO, ipa: '/ˈtræv.əl/', partOfSpeech: null } }, true);
    expect(slashed[1]).toEqual({ key: 'detail', params: { word: 'travel', extra: '/ˈtræv.əl/' } });
    const noDetail = lessonExplanation({ ...q, wordInfo: { ...INFO, ipa: ' ', partOfSpeech: null } }, true);
    expect(keys(noDetail)).toEqual(['wordToMeaning', 'exampleWithMeaning']);
  });

  it('loại từ đổi theo ngôn ngữ giao diện qua posLabel; nhãn rỗng thì bỏ', () => {
    const q = { type: 'mcq' as const, correctAnswer: 'du lich', wordInfo: INFO };
    expect(lessonExplanation(q, true, null, (p) => (p === 'verb' ? 'dong tu' : p))[1]).toEqual({ key: 'detail', params: { word: 'travel', extra: '/ˈtræv.əl/ · dong tu' } });
    expect(lessonExplanation(q, true, null, () => ' ')[1]).toEqual({ key: 'detail', params: { word: 'travel', extra: '/ˈtræv.əl/' } });
  });

  it('không có câu ví dụ thì bỏ dòng ví dụ; không có nghĩa câu thì chỉ câu', () => {
    const q = { type: 'mcq' as const, correctAnswer: 'du lich', wordInfo: { ...INFO, exampleMeaning: null } };
    expect(lessonExplanation(q, true).at(-1)).toEqual({ key: 'example', params: { sentence: 'I travel to Hue every summer.' } });
    const none = lessonExplanation({ ...q, wordInfo: { ...INFO, exampleSentence: null } }, true);
    expect(keys(none)).toEqual(['wordToMeaning', 'detail']);
  });

  it('thiếu nghĩa: chỉ nêu từ; không có wordInfo hoặc từ rỗng: không có giải thích', () => {
    const q = { type: 'mcq' as const, correctAnswer: 'travel', wordInfo: { ...INFO, meaning: '', ipa: null, partOfSpeech: null, exampleSentence: null } };
    expect(lessonExplanation(q, true)).toEqual([{ key: 'wordOnly', params: { word: 'travel' } }]);
    expect(lessonExplanation({ ...q, wordInfo: null }, false, 'x')).toEqual([]);
    expect(lessonExplanation({ ...q, wordInfo: { ...INFO, word: '  ' } }, true)).toEqual([]);
  });

  it('sai nhưng không có lựa chọn hoặc lựa chọn trùng đáp án: dùng câu giải thích thường', () => {
    const q = { type: 'listen_choose' as const, correctAnswer: 'travel', wordInfo: INFO };
    expect(lessonExplanation(q, false)[0]?.key).toBe('listen');
    expect(lessonExplanation(q, false, ' TRAVEL ')[0]?.key).toBe('listen');
  });

  it('không tham số nào rỗng hoặc undefined', () => {
    for (const type of ['mcq', 'fill_blank', 'spelling', 'listen_choose'] as const) {
      for (const line of lessonExplanation({ type, correctAnswer: 'travel', wordInfo: INFO }, false, 'other')) {
        for (const v of Object.values(line.params)) expect(v.trim()).not.toBe('');
      }
    }
  });
});
