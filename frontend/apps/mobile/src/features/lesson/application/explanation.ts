import type { QuestionType } from '../../../domain/types';

/** Dữ liệu của từ đang hỏi (`question.wordInfo`, API-62). Từ và câu ví dụ là tiếng Anh, nghĩa là tiếng Việt. */
export interface LessonWordInfo {
  word: string;
  meaning: string;
  partOfSpeech: string | null;
  ipa: string | null;
  exampleSentence: string | null;
  exampleMeaning: string | null;
}

/** Khóa i18n `lesson.explain.<key>`. */
export type ExplanationKey =
  | 'wordToMeaning'
  | 'wordToMeaningWrong'
  | 'meaningToWord'
  | 'meaningToWordWrong'
  | 'fillBlank'
  | 'fillBlankWrong'
  | 'spelling'
  | 'listen'
  | 'listenWrong'
  | 'wordOnly'
  | 'detail'
  | 'example'
  | 'exampleWithMeaning'
  | 'fullSentence'
  | 'fullSentenceWithMeaning';

export interface ExplanationLine {
  key: ExplanationKey;
  params: Record<string, string>;
}

export interface ExplanationInput {
  type: QuestionType;
  correctAnswer: string;
  wordInfo: LessonWordInfo | null;
}

const text = (v: string | null | undefined): string => (v ?? '').trim();
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Lời giải thích sau một câu Lesson, ghép từ `wordInfo` theo loại câu và đúng/sai (server không trả câu văn, không dùng AI).
 * Trường thiếu thì bỏ cả phần đó; không có `wordInfo` hoặc thiếu từ thì không có lời giải thích. Khi sai, câu đầu nhắc lựa
 * chọn của người học (`chosen`) nếu khác đáp án; đáp án đúng đã hiện ở dòng riêng của bảng phản hồi.
 */
export function lessonExplanation(
  q: ExplanationInput,
  correct: boolean,
  chosen: string | null = null,
  /** Tên loại từ theo ngôn ngữ giao diện (server trả `noun`, `verb`…); mặc định giữ nguyên. */
  posLabel: (pos: string) => string = (pos) => pos,
): ExplanationLine[] {
  const info = q.wordInfo;
  const word = text(info?.word);
  if (!info || !word) return [];
  const meaning = text(info.meaning);
  const picked = text(chosen);
  const wrongWith = !correct && picked !== '' && !same(picked, q.correctAnswer) ? picked : null;
  const lines: ExplanationLine[] = [];

  if (!meaning) {
    lines.push({ key: 'wordOnly', params: { word } });
  } else {
    const base = { word, meaning };
    switch (q.type) {
      case 'mcq': {
        // Đáp án là từ tiếng Anh: hỏi nghĩa → từ; còn lại hỏi từ → nghĩa.
        const toWord = same(q.correctAnswer, word);
        const key = toWord ? 'meaningToWord' : 'wordToMeaning';
        lines.push(wrongWith ? { key: `${key}Wrong`, params: { ...base, chosen: wrongWith } } : { key, params: base });
        break;
      }
      case 'fill_blank':
        lines.push(wrongWith ? { key: 'fillBlankWrong', params: { ...base, chosen: wrongWith } } : { key: 'fillBlank', params: base });
        break;
      case 'spelling':
        lines.push({ key: 'spelling', params: base });
        break;
      case 'listen_choose':
        lines.push(wrongWith ? { key: 'listenWrong', params: { ...base, chosen: wrongWith } } : { key: 'listen', params: base });
        break;
    }
  }

  const ipa = text(info.ipa);
  const rawPos = text(info.partOfSpeech);
  const pos = rawPos ? text(posLabel(rawPos)) : '';
  const extra = [ipa ? `/${ipa.replace(/^\/+|\/+$/g, '')}/` : '', pos].filter(Boolean).join(' · ');
  if (extra) lines.push({ key: 'detail', params: { word, extra } });

  const sentence = text(info.exampleSentence);
  const sentenceMeaning = text(info.exampleMeaning);
  if (sentence) {
    const full = q.type === 'fill_blank';
    if (sentenceMeaning) lines.push({ key: full ? 'fullSentenceWithMeaning' : 'exampleWithMeaning', params: { sentence, meaning: sentenceMeaning } });
    else lines.push({ key: full ? 'fullSentence' : 'example', params: { sentence } });
  }
  return lines;
}
