import { describe, expect, it } from 'vitest';
import cases from '@pela/fixtures/listening-import-cases.json';
import sampleCsv from '@pela/fixtures/mock/listening-import.csv?raw';
import {
  analyzeListeningCsv,
  DEFAULT_LISTENING_RULES,
  LISTENING_CSV_COLUMNS,
  mergeIssues,
  parseCsv,
  parseListeningCsv,
  speakersOf,
  transcriptChars,
  validateListeningClip,
  type ListeningClipDraft,
} from './listeningImport';

describe('validateListeningClip: test vector dùng chung', () => {
  for (const c of cases.cases) {
    it(`${c.id}: ${c.description}`, () => {
      const issues = validateListeningClip(c.clip as ListeningClipDraft, cases.rules, 0);
      expect(issues.map((i) => ({ code: i.code, column: i.column, row: i.row }))).toEqual(c.expect);
      expect(issues.every((i) => i.clipIndex === 0)).toBe(true);
    });
  }
});

describe('speakersOf / transcriptChars', () => {
  it('người nói theo thứ tự xuất hiện, bỏ khoảng trắng; đếm ký tự trên chữ đã trim', () => {
    const clip = { lines: [{ row: 1, speaker: ' A ', en: ' hi ', vi: '' }, { row: 2, speaker: 'B', en: 'yo', vi: '' }, { row: 3, speaker: 'A', en: 'x', vi: '' }] };
    expect(speakersOf(clip)).toEqual(['A', 'B']);
    expect(transcriptChars(clip)).toBe(5);
  });
});

describe('parseCsv', () => {
  it('bỏ BOM, chấp nhận CRLF, LF và CR', () => {
    for (const eol of ['\r\n', '\n', '\r']) {
      const out = parseCsv(`﻿a,b${eol}c,d${eol}`);
      expect(out).toEqual([
        { row: 1, cells: ['a', 'b'] },
        { row: 2, cells: ['c', 'd'] },
      ]);
    }
  });
  it('ô trong ngoặc kép: dấu phẩy, "" và xuống dòng; số dòng tính theo bản ghi', () => {
    const out = parseCsv('a,b\r\n"x, y","he said ""hi""\r\nnext"\r\nlast,z');
    expect(out[1]!.cells).toEqual(['x, y', 'he said "hi"\r\nnext']);
    expect(out[2]).toEqual({ row: 3, cells: ['last', 'z'] });
  });
  it('ô rỗng, dòng cuối không có xuống dòng, dòng trống bị bỏ', () => {
    expect(parseCsv('a,,c\n\nd,e,')).toEqual([
      { row: 1, cells: ['a', '', 'c'] },
      { row: 3, cells: ['d', 'e', ''] },
    ]);
  });
});

const HEADER = 'clip_code,title,topic,cefr_level,row_type,speaker,voice,text_en,text_vi,question_type,option_a,option_b,option_c,option_d,answer,explanation';

describe('parseListeningCsv', () => {
  it('sai cột → WRONG_COLUMNS, không có clip', () => {
    expect(parseListeningCsv('clip_code,title\r\nA,B')).toEqual({ clips: [], issues: [{ clipIndex: null, row: 1, column: null, code: 'WRONG_COLUMNS' }] });
  });
  it('file rỗng hoặc chỉ có tiêu đề → NO_CLIPS', () => {
    expect(parseListeningCsv(HEADER).issues.map((i) => i.code)).toEqual(['NO_CLIPS']);
    expect(parseListeningCsv('').issues.map((i) => i.code)).toEqual(['WRONG_COLUMNS']);
  });
  it('nhóm theo clip_code, lấy title/topic/level ở dòng đầu, giọng theo người nói, đáp án chuẩn hóa chữ hoa', () => {
    const csv = `﻿${HEADER}\r\nX1,T,Daily Life,A1,line,A,Kore,Hi,Chào,,,,,,,\r\nX1,,,,line,B,Puck,Yo,Ừ,,,,,,,\r\nX1,,,,question,,,What?,,choose_heard,a,b,c,d,c,Vì sao\r\nX2,U,Travel,A2,line,A,Kore,Hello,Chào,,,,,,,\r\n`;
    const { clips, issues } = parseListeningCsv(csv);
    expect(issues).toEqual([]);
    expect(clips.map((c) => c.clipCode)).toEqual(['X1', 'X2']);
    expect(clips[0]).toMatchObject({ row: 2, title: 'T', topic: 'Daily Life', cefrLevel: 'A1', voices: { A: 'Kore', B: 'Puck' } });
    expect(clips[0]!.lines.map((l) => l.row)).toEqual([2, 3]);
    expect(clips[0]!.questions[0]).toMatchObject({ row: 4, answer: 'C', options: ['a', 'b', 'c', 'd'] });
  });
  it('lỗi dòng: row_type lạ, thiếu clip_code, title lệch trong cùng clip, giọng xung đột', () => {
    const csv = `${HEADER}\nX1,T,D,A1,line,A,Kore,Hi,,,,,,,,\n,,,,line,A,,Hi,,,,,,,,\nX1,Other,,,line,A,Puck,Hi,,,,,,,,\nX1,,,,bogus,,,,,,,,,,,`;
    const { issues } = parseListeningCsv(csv);
    expect(issues.map((i) => `${i.row}:${i.code}`)).toEqual(['3:CLIP_CODE_REQUIRED', '4:CLIP_FIELD_MISMATCH', '4:VOICE_CONFLICT', '5:ROW_TYPE_INVALID']);
  });
});

describe('bản chép CSV mẫu', () => {
  it('đọc được hết, không lỗi cấu trúc, mọi clip hợp lệ với luật mặc định + 2 giọng mẫu', () => {
    const rules = { ...DEFAULT_LISTENING_RULES, voices: ['Kore', 'Puck', 'Zephyr', 'Charon', 'Leda', 'Aoede', 'Fenrir', 'Orus'] };
    const { clips, issues } = analyzeListeningCsv(sampleCsv, rules);
    expect(clips.length).toBeGreaterThan(50);
    expect(issues.filter((i) => i.code === 'WRONG_COLUMNS' || i.code === 'NO_CLIPS' || i.code === 'ROW_TYPE_INVALID' || i.code === 'CLIP_FIELD_MISMATCH')).toEqual([]);
  });
});

describe('mergeIssues', () => {
  it('khử trùng theo (clipIndex, row, column, code), giữ thứ tự', () => {
    const a = { clipIndex: 0, row: 2, column: 'title', code: 'TITLE_REQUIRED' };
    const b = { clipIndex: 0, row: 2, column: 'title', code: 'TITLE_REQUIRED', message: 'server' };
    const c = { clipIndex: 1, row: null, column: null, code: 'NO_LINES' };
    expect(mergeIssues([a], [b, c])).toEqual([a, c]);
  });
});

describe('mergeIssues: lỗi server không chi tiết trùng lỗi client có chi tiết', () => {
  it('chỉ giữ bản có chi tiết; hai lỗi cùng loại ở hai câu khác nhau vẫn giữ cả hai', () => {
    const client = [
      { clipIndex: 0, row: 11, column: 'option_a', code: 'OPTIONS_NOT_DISTINCT', question: 1, option: 'B' },
      { clipIndex: 0, row: 14, column: 'voice', code: 'VOICE_REQUIRED', speaker: 'A' },
    ];
    const server = [
      { clipIndex: 0, row: 11, column: 'option_a', code: 'OPTIONS_NOT_DISTINCT', message: 'x' },
      { clipIndex: 0, row: 14, column: 'voice', code: 'VOICE_REQUIRED', message: 'y' },
      { clipIndex: 1, row: 5, column: 'title', code: 'TITLE_REQUIRED', message: 'z' },
    ];
    expect(mergeIssues(client, server)).toEqual([...client, server[2]]);
    const twoQuestions = [{ ...client[0]!, row: null, question: 1 }, { ...client[0]!, row: null, question: 2 }];
    expect(mergeIssues(twoQuestions)).toHaveLength(2);
  });
});

describe('chi tiết phân biệt lỗi cùng loại trong một bài', () => {
  const base = cases.cases.find((c) => c.id === 'valid')!.clip as ListeningClipDraft;
  const rules = cases.rules;
  it('giọng: ghi tên người nói', () => {
    const clip: ListeningClipDraft = { ...base, voices: {} };
    const issues = validateListeningClip(clip, rules, 0);
    expect(issues.map((i) => [i.code, i.speaker])).toEqual([['VOICE_REQUIRED', 'A'], ['VOICE_REQUIRED', 'B']]);
    expect(mergeIssues(issues)).toHaveLength(2);
  });
  it('câu hỏi: ghi số thứ tự; lựa chọn trống hoặc trùng ghi chữ cái; hai câu cùng lỗi không bị gộp dù cùng dòng', () => {
    const q = { ...base.questions[0]!, row: null };
    const clip: ListeningClipDraft = {
      ...base,
      questions: [
        { ...q, options: ['a', '', 'c', 'd'] },
        { ...q, options: ['a', 'b', 'A', 'd'] },
        { ...q, explanation: '' },
        { ...q, explanation: '' },
      ],
    };
    const issues = validateListeningClip(clip, rules, 0);
    expect(issues.map((i) => [i.code, i.question, i.option])).toEqual([
      ['OPTION_EMPTY', 1, 'B'],
      ['OPTIONS_NOT_DISTINCT', 2, 'C'],
      ['EXPLANATION_REQUIRED', 3, undefined],
      ['EXPLANATION_REQUIRED', 4, undefined],
    ]);
    expect(mergeIssues(issues)).toHaveLength(4);
  });
});

describe('evidence_line (không bắt buộc)', () => {
  const header = LISTENING_CSV_COLUMNS.join(',');
  const line = 'C1,T,Travel,A1,line,A,Kore,Hello there,Xin chào,,,,,,,';
  const question = 'C1,,,,question,,,What?,,choose_heard,a,b,c,d,A,Vì thế';
  const codes = (cell: string) =>
    analyzeListeningCsv(`${header},evidence_line\n${line},\n${question},${cell}\n`, DEFAULT_LISTENING_RULES).issues.map((i) => i.code);

  it('file theo mẫu cũ vẫn đọc được, không có câu căn cứ', () => {
    const { clips, issues } = parseListeningCsv(`${header}\n${line}\n${question}\n`);
    expect(issues).toEqual([]);
    expect(clips[0]!.questions[0]!.evidenceLine).toBeNull();
  });

  it('đếm từ 1 trong CSV, từ 0 trong bản nháp; ngoài lời thoại hoặc không phải số thì báo lỗi', () => {
    expect(parseListeningCsv(`${header},evidence_line\n${line},\n${question},1\n`).clips[0]!.questions[0]!.evidenceLine).toBe(0);
    expect(codes('')).toEqual([]);
    expect(codes('1')).toEqual([]);
    for (const bad of ['0', '2', 'abc']) expect(codes(bad)).toEqual(['EVIDENCE_LINE_INVALID']);
  });
});
