/**
 * Nhập Listening bằng CSV (UC-19, BR-37, AS-16): kiểu bản nháp, bộ đọc CSV theo mẫu và bộ kiểm tra từng clip.
 * Dùng chung cho admin-web và mock; server vẫn là nguồn đúng, lỗi server gộp với lỗi ở đây theo (clipIndex, row, column, code).
 * Mã lỗi (`code`) là khoá để giao diện tra chữ hiển thị; không có chữ hiển thị trong file này.
 */

export const LISTENING_CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export const LISTENING_QUESTION_TYPES = ['choose_heard', 'fill_blank', 'dialogue_question'] as const;
export type ListeningQuestionType = (typeof LISTENING_QUESTION_TYPES)[number];
export const ANSWER_KEYS = ['A', 'B', 'C', 'D'] as const;

/** Cột của mẫu CSV (Admin.QuestionBank.ImportListening), đúng thứ tự. */
export const LISTENING_CSV_COLUMNS = [
  'clip_code',
  'title',
  'topic',
  'cefr_level',
  'row_type',
  'speaker',
  'voice',
  'text_en',
  'text_vi',
  'question_type',
  'option_a',
  'option_b',
  'option_c',
  'option_d',
  'answer',
  'explanation',
] as const;

/** Cột cuối không bắt buộc (file theo mẫu cũ vẫn nhập được): số thứ tự câu thoại làm căn cứ, từ 1 trong bài. */
export const LISTENING_EVIDENCE_COLUMN = 'evidence_line';

/** Giới hạn mặc định phía client khi server chưa trả cấu hình (MNT-3: giá trị thật nằm ở system_setting). */
export const LISTENING_LIMITS = {
  maxCsvBytes: 2 * 1024 * 1024,
  maxTranscriptChars: 3000,
  maxSpeakers: 2,
} as const;

export interface ListeningLineDraft {
  /** Dòng CSV gốc; null khi Admin thêm ở bản xem trước. */
  row: number | null;
  speaker: string;
  en: string;
  vi: string;
}

export interface ListeningQuestionDraft {
  row: number | null;
  type: string;
  text: string;
  /** Lựa chọn A, B, C, D theo thứ tự. */
  options: string[];
  answer: string;
  explanation: string;
  /** Chỉ số từ 0 trong `lines` của câu thoại làm căn cứ; thiếu hoặc null = không chỉ ra. */
  evidenceLine?: number | null;
}

export interface ListeningClipDraft {
  clipCode: string;
  row: number | null;
  title: string;
  topic: string;
  cefrLevel: string;
  /** Người nói → tên giọng dựng sẵn của TTS. */
  voices: Record<string, string>;
  lines: ListeningLineDraft[];
  questions: ListeningQuestionDraft[];
}

export interface ImportIssue {
  /** null = lỗi cả file. */
  clipIndex: number | null;
  /** Số dòng CSV (dòng tiêu đề là 1); null với dòng Admin thêm tay. */
  row: number | null;
  column: string | null;
  code: string;
  /** Chỉ có khi lỗi đến từ server (câu của server dùng cho mã lạ). */
  message?: string;
  /** Chi tiết để phân biệt lỗi cùng loại trong một bài: tên người nói (lỗi giọng). */
  speaker?: string;
  /** Chi tiết để phân biệt lỗi cùng loại trong một bài: số thứ tự câu hỏi (từ 1). */
  question?: number;
  /** Chi tiết: chữ cái lựa chọn (A–D) bị trống hoặc trùng với lựa chọn đứng trước. */
  option?: string;
}

export interface ListeningRules {
  maxTranscriptChars: number;
  maxSpeakers: number;
  /** Giọng có sẵn; rỗng nghĩa là chưa biết danh sách (không kiểm VOICE_UNKNOWN). */
  voices: readonly string[];
}

export const DEFAULT_LISTENING_RULES: ListeningRules = {
  maxTranscriptChars: LISTENING_LIMITS.maxTranscriptChars,
  maxSpeakers: LISTENING_LIMITS.maxSpeakers,
  voices: [],
};

/** Danh sách người nói theo thứ tự xuất hiện. */
export function speakersOf(clip: Pick<ListeningClipDraft, 'lines'>): string[] {
  const seen: string[] = [];
  for (const line of clip.lines) {
    const s = line.speaker.trim();
    if (s && !seen.includes(s)) seen.push(s);
  }
  return seen;
}

/** Số ký tự lời thoại tiếng Anh (phần TTS đọc), tính trên chữ đã trim. */
export function transcriptChars(clip: Pick<ListeningClipDraft, 'lines'>): number {
  return clip.lines.reduce((n, l) => n + l.en.trim().length, 0);
}

const norm = (s: string) => s.trim().toLowerCase();

/**
 * Kiểm một clip theo BR-37 và UC-19 E3. `clipIndex` gắn vào từng lỗi. Lỗi được xếp theo thứ tự ổn định:
 * trường clip, người nói và giọng, lời thoại, câu hỏi.
 */
export function validateListeningClip(clip: ListeningClipDraft, rules: ListeningRules, clipIndex: number): ImportIssue[] {
  const issues: ImportIssue[] = [];
  const add = (code: string, column: string | null, row: number | null = clip.row, detail: { speaker?: string; question?: number; option?: string } = {}) =>
    issues.push({ clipIndex, row, column, code, ...detail });

  if (!clip.title.trim()) add('TITLE_REQUIRED', 'title');
  if (!clip.topic.trim()) add('TOPIC_REQUIRED', 'topic');
  if (!(LISTENING_CEFR_LEVELS as readonly string[]).includes(clip.cefrLevel.trim())) add('CEFR_INVALID', 'cefr_level');

  const speakers = speakersOf(clip);
  if (clip.lines.length === 0) add('NO_LINES', 'row_type');
  if (speakers.length > rules.maxSpeakers) add('TOO_MANY_SPEAKERS', 'speaker');

  for (const line of clip.lines) {
    if (!line.speaker.trim()) add('SPEAKER_REQUIRED', 'speaker', line.row);
    if (!line.en.trim()) add('LINE_TEXT_REQUIRED', 'text_en', line.row);
  }

  for (const speaker of speakers) {
    const voice = (clip.voices[speaker] ?? '').trim();
    const firstRow = clip.lines.find((l) => l.speaker.trim() === speaker)?.row ?? null;
    if (!voice) add('VOICE_REQUIRED', 'voice', firstRow, { speaker });
    else if (rules.voices.length > 0 && !rules.voices.includes(voice)) add('VOICE_UNKNOWN', 'voice', firstRow, { speaker });
  }
  if (speakers.length === 2) {
    const [a, b] = speakers.map((s) => norm(clip.voices[s] ?? ''));
    if (a && b && a === b) add('SAME_VOICE', 'voice', clip.lines.find((l) => l.speaker.trim() === speakers[1])?.row ?? null, { speaker: speakers[1]! });
  }

  if (transcriptChars(clip) > rules.maxTranscriptChars) add('TRANSCRIPT_TOO_LONG', 'text_en');

  if (clip.questions.length === 0) add('NO_QUESTIONS', 'row_type');
  for (const [qi, q] of clip.questions.entries()) {
    const row = q.row;
    const question = { question: qi + 1 };
    if (!(LISTENING_QUESTION_TYPES as readonly string[]).includes(q.type.trim())) add('QUESTION_TYPE_INVALID', 'question_type', row, question);
    if (!q.text.trim()) add('QUESTION_TEXT_REQUIRED', 'text_en', row, question);
    else if (q.type.trim() === 'fill_blank' && !q.text.includes('___')) add('FILL_BLANK_NO_BLANK', 'text_en', row, question);

    if (q.options.length !== 4) add('OPTIONS_COUNT', 'option_a', row, question);
    else if (q.options.some((o) => !o.trim())) add('OPTION_EMPTY', 'option_a', row, { ...question, option: ANSWER_KEYS[q.options.findIndex((o) => !o.trim())] });
    else if (new Set(q.options.map(norm)).size !== 4) {
      const seen = new Set<string>();
      const dup = q.options.findIndex((o) => seen.size === seen.add(norm(o)).size);
      add('OPTIONS_NOT_DISTINCT', 'option_a', row, { ...question, option: ANSWER_KEYS[dup] });
    }

    if (!(ANSWER_KEYS as readonly string[]).includes(q.answer.trim())) add('ANSWER_INVALID', 'answer', row, question);
    if (!q.explanation.trim()) add('EXPLANATION_REQUIRED', 'explanation', row, question);
    const evidence = q.evidenceLine ?? null;
    if (evidence !== null && !(Number.isInteger(evidence) && evidence >= 0 && evidence < clip.lines.length)) add('EVIDENCE_LINE_INVALID', LISTENING_EVIDENCE_COLUMN, row, question);
  }
  return issues;
}

/** Khoá để gộp lỗi client và server mà không trùng. */
export const issueKey = (i: ImportIssue) => `${i.clipIndex ?? '-'}|${i.row ?? '-'}|${i.column ?? '-'}|${i.code}|${i.speaker ?? ''}|${i.question ?? ''}|${i.option ?? ''}`;

export function mergeIssues(...lists: readonly (readonly ImportIssue[])[]): ImportIssue[] {
  const out = new Map<string, ImportIssue>();
  for (const list of lists) for (const i of list) if (!out.has(issueKey(i))) out.set(issueKey(i), i);
  const all = [...out.values()];
  // Lỗi của server không có chi tiết (người nói, số câu, lựa chọn) trùng vị trí và mã với một lỗi có chi tiết thì bỏ,
  // để mỗi lỗi chỉ hiện một lần (bản có chi tiết dễ phân biệt hơn).
  const base = (i: ImportIssue) => `${i.clipIndex ?? '-'}|${i.row ?? '-'}|${i.column ?? '-'}|${i.code}`;
  const hasDetail = (i: ImportIssue) => i.speaker !== undefined || i.question !== undefined || i.option !== undefined;
  const detailed = new Set(all.filter(hasDetail).map(base));
  return all.filter((i) => hasDetail(i) || !detailed.has(base(i)));
}

/**
 * Đọc CSV theo RFC 4180: bỏ BOM, chấp nhận CRLF, LF hoặc CR, ô trong ngoặc kép có dấu phẩy, xuống dòng và `""`.
 * Trả mỗi bản ghi kèm số dòng bản ghi bắt đầu (dòng tiêu đề là 1; đếm theo bản ghi, không theo dòng vật lý).
 */
export function parseCsv(input: string): { row: number; cells: string[] }[] {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const records: { row: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let started = false;
  let row = 1;
  const endRecord = () => {
    cells.push(cell);
    // dòng trống hoàn toàn (không có ô nào) không tính là bản ghi nhưng vẫn chiếm một số dòng
    if (!(cells.length === 1 && cells[0] === '' && !started)) records.push({ row, cells });
    row += 1;
    cells = [];
    cell = '';
    started = false;
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell === '') {
      quoted = true;
      started = true;
    } else if (ch === ',') {
      cells.push(cell);
      cell = '';
      started = true;
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      endRecord();
    } else {
      cell += ch;
      started = true;
    }
  }
  if (started || cell !== '' || cells.length > 0) endRecord();
  return records;
}

/** Số thứ tự từ 1 trong CSV → chỉ số từ 0; ô trống → null; không đọc được → -1 để bộ kiểm báo EVIDENCE_LINE_INVALID. */
function parseEvidenceLine(cell: string): number | null {
  const text = cell.trim();
  if (!text) return null;
  return /^\d+$/.test(text) ? Number(text) - 1 : -1;
}

export interface ParsedListeningCsv {
  clips: ListeningClipDraft[];
  /** Lỗi của bước đọc (sai cột, dòng không hợp lệ, trường clip không thống nhất). */
  issues: ImportIssue[];
}

/** Đọc CSV Listening thành các bản nháp clip (nhóm theo clip_code). Chưa kiểm BR-37: dùng `validateListeningClip`. */
export function parseListeningCsv(input: string): ParsedListeningCsv {
  const records = parseCsv(input);
  const header = records[0];
  const hasEvidence = header?.cells.length === LISTENING_CSV_COLUMNS.length + 1 && header.cells.at(-1)?.trim() === LISTENING_EVIDENCE_COLUMN;
  const wrongColumns =
    !header || (header.cells.length !== LISTENING_CSV_COLUMNS.length && !hasEvidence) || LISTENING_CSV_COLUMNS.some((c, i) => header.cells[i]?.trim() !== c);
  if (wrongColumns) return { clips: [], issues: [{ clipIndex: null, row: 1, column: null, code: 'WRONG_COLUMNS' }] };

  const col = Object.fromEntries(LISTENING_CSV_COLUMNS.map((c, i) => [c, i])) as Record<(typeof LISTENING_CSV_COLUMNS)[number], number>;
  const clips: ListeningClipDraft[] = [];
  const byCode = new Map<string, number>();
  const issues: ImportIssue[] = [];

  for (const rec of records.slice(1)) {
    const get = (c: (typeof LISTENING_CSV_COLUMNS)[number]) => (rec.cells[col[c]] ?? '').trim();
    const row = rec.row;
    const code = get('clip_code');
    if (!code) {
      issues.push({ clipIndex: null, row, column: 'clip_code', code: 'CLIP_CODE_REQUIRED' });
      continue;
    }
    let index = byCode.get(code);
    if (index === undefined) {
      index = clips.length;
      byCode.set(code, index);
      clips.push({ clipCode: code, row, title: '', topic: '', cefrLevel: '', voices: {}, lines: [], questions: [] });
    }
    const clip = clips[index]!;

    for (const [field, column] of [
      ['title', 'title'],
      ['topic', 'topic'],
      ['cefrLevel', 'cefr_level'],
    ] as const) {
      const value = get(column);
      if (!value) continue;
      if (!clip[field]) clip[field] = value;
      else if (clip[field] !== value) issues.push({ clipIndex: index, row, column, code: 'CLIP_FIELD_MISMATCH' });
    }

    const rowType = get('row_type');
    if (rowType === 'line') {
      const speaker = get('speaker');
      clip.lines.push({ row, speaker, en: get('text_en'), vi: get('text_vi') });
      const voice = get('voice');
      if (speaker && voice) {
        if (!clip.voices[speaker]) clip.voices[speaker] = voice;
        else if (clip.voices[speaker] !== voice) issues.push({ clipIndex: index, row, column: 'voice', code: 'VOICE_CONFLICT' });
      }
    } else if (rowType === 'question') {
      clip.questions.push({
        row,
        type: get('question_type'),
        text: get('text_en'),
        options: [get('option_a'), get('option_b'), get('option_c'), get('option_d')],
        answer: get('answer').toUpperCase(),
        explanation: get('explanation'),
        evidenceLine: hasEvidence ? parseEvidenceLine(rec.cells[LISTENING_CSV_COLUMNS.length] ?? '') : null,
      });
    } else {
      issues.push({ clipIndex: index, row, column: 'row_type', code: 'ROW_TYPE_INVALID' });
    }
  }
  if (clips.length === 0 && issues.length === 0) issues.push({ clipIndex: null, row: null, column: null, code: 'NO_CLIPS' });
  return { clips, issues };
}

/** Đọc CSV rồi kiểm từng clip: kết quả đầy đủ để xem trước. */
export function analyzeListeningCsv(input: string, rules: ListeningRules): ParsedListeningCsv {
  const parsed = parseListeningCsv(input);
  const issues = [...parsed.issues];
  parsed.clips.forEach((clip, i) => issues.push(...validateListeningClip(clip, rules, i)));
  return { clips: parsed.clips, issues: mergeIssues(issues) };
}
