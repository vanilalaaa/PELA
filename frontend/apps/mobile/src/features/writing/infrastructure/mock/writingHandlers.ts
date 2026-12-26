import type { Schemas, paths } from '@pela/api-contract';
import { countWords } from '@pela/domain';
import writingFixture from '@pela/fixtures/mock/writing.json';
import type { CefrLevel } from '../../../../domain/types';
import type { WritingHistoryPageDto, WritingSubmissionDto, WritingSubmitRequestDto } from '../../../../core/infrastructure/http/contractTypes';
import { EMPTY_SCENARIO, fail, intParam, missingParam, reply, type FakeRequest, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import { learnerStats } from '../../../../core/infrastructure/fakeServer/learnerStats';
import { writingDraftModel } from './writingDraftModel';

/**
 * Handler của server giả cho /practice/writing/* (openapi).
 * Bài nộp đi qua `pending` rồi tự thành `graded` sau `settings.gradeDelayMs` (chấm khi đọc lại); điểm, sao, lượt/ngày do
 * server giả quyết như server thật (BR-23, BR-29). Lượt chấm còn lại: `GET /practice/writing/quota` (API-54).
 * Nháp đồng bộ qua `/sync/push` và `/sync/pull` (writingDraftModel.ts); mobile không gọi /drafts (K30).
 */

type DismissResponse = paths['/practice/writing/vocab-suggestions/{suggestionId}/dismiss']['post']['responses'][200]['content']['application/json'];
type TaskType = NonNullable<Schemas['WritingBankPrompt']['taskType']>;
type Status = Schemas['WritingSubmission']['status'];
type IssueCategory = Schemas['WritingIssue']['category'];

interface FixturePrompt {
  questionId: string;
  topic: string;
  cefrLevel: CefrLevel;
  taskType: TaskType;
  minWords: number;
  maxWords: number;
  text: string;
}

export interface WritingFixture {
  settings: {
    dailyLimit: number;
    aiPromptDailyLimit: number;
    vocabSuggestionsMax: number;
    freeformMinWords: number;
    freeformMaxWords: number;
    gradeDelayMs: number;
    retryDelayMinutes: number;
    starBands: { minScore: number; stars: number }[];
  };
  prompts: FixturePrompt[];
  aiPrompt: { promptText: string; taskType: TaskType; minWords: number; maxWords: number };
  grading: {
    criteria: { task_achievement: number; coherence: number; vocabulary: number; grammar: number };
    comment: string;
    issues: { original: string; suggestion: string; category: IssueCategory; severity: 'error' | 'suggestion'; explanationVi: string }[];
    vocabSuggestions: Omit<Schemas['WritingVocabSuggestion'], 'suggestionId' | 'status'>[];
  };
}

export const WRITING_FIXTURE = writingFixture as unknown as WritingFixture;

/** Kịch bản dev của Writing. */
export const WRITING_SCENARIOS = {
  quotaExceeded: 'writing.quotaExceeded',
  aiFallback: 'writing.aiFallback',
  noPrompt: 'writing.noPrompt',
  retryQueued: 'writing.retryQueued',
  gradeFailed: 'writing.gradeFailed',
  vocabConflict: 'writing.vocabConflict',
  vocabFailed: 'writing.vocabFailed',
  longHistory: 'writing.longHistory',
  draftDeleted: 'writing.draftDeleted',
} as const;

/** Số bài đã chấm thêm vào lịch sử khi bật kịch bản longHistory (đủ để thấy tải trang). */
export const LONG_HISTORY_COUNT = 30;

interface Graded {
  score: number;
  starsEarned: number;
  criteria: WritingFixture['grading']['criteria'];
  comment: string;
  rewrites: string[];
  issues: Schemas['WritingIssue'][];
  suggestionIds: string[];
  gradedAt: string;
}

interface StoredSubmission {
  userId: string;
  submissionId: string;
  promptSource: Schemas['WritingSubmitRequest']['promptSource'];
  promptQuestionId: string | null;
  promptText: string | null;
  /** Tiêu đề bài tự do (API-56). */
  title: string | null;
  text: string;
  wordCount: number;
  status: Status;
  /** Thời điểm nhận bài (ms); bài nháp do hết lượt cũng có để sắp xếp. */
  receivedMs: number;
  submittedAt: string | null;
  nextRetryAt: string | null;
  graded: Graded | null;
}

interface StoredSuggestion extends Omit<Schemas['WritingVocabSuggestion'], 'status'> {
  userId: string;
  status: Schemas['WritingVocabSuggestion']['status'];
  vocabId: string | null;
  reviewCardId: string | null;
}

interface WritingState {
  submissions: Record<string, StoredSubmission>;
  /** Đề AI đã phát (ragCacheId → người nhận và nội dung). */
  rag: Record<string, { userId: string; promptText: string; minWords: number; maxWords: number; issuedDay: string }>;
  suggestions: Record<string, StoredSuggestion>;
}

export interface WritingHandlerDeps {
  /** Trình độ của người học (đề lọc theo topic + trình độ). */
  learnerLevel: () => CefrLevel | null;
  /** Sở thích trong khảo sát; thiếu thì không chủ đề nào hợp sở thích. */
  learnerInterests?: () => readonly string[];
}

type WritingTopicsDto = paths['/practice/writing/topics']['get']['responses'][200]['content']['application/json'];
type WritingQuotaDto = paths['/practice/writing/quota']['get']['responses'][200]['content']['application/json'];

/**
 * Như `TopicPreference.rank` của backend: vị trí của sở thích đầu tiên khớp một từ của chủ đề (từ bắt đầu bằng khóa:
 * tech → "Technology"); không khớp thì vô cực.
 */
export function topicPreferenceRank(topic: string, interests: readonly string[]): number {
  const words = topic.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  for (let i = 0; i < interests.length; i += 1) {
    const key = (interests[i] ?? '').trim().toLowerCase();
    if (key && words.some((w) => w.startsWith(key))) return i;
  }
  return Number.POSITIVE_INFINITY;
}

/** Múi giờ của người học mặc định (`Me.timezone` = Asia/Ho_Chi_Minh, không có giờ mùa hè). */
const TZ_OFFSET_MS = 7 * 3_600_000;
const localDay = (ms: number) => new Date(ms + TZ_OFFSET_MS).toISOString().slice(0, 10);
function nextMidnightIso(ms: number): string {
  const local = new Date(ms + TZ_OFFSET_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + 1) - TZ_OFFSET_MS).toISOString();
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const findPhrase = (text: string, phrase: string) => new RegExp(`\\b${escapeRegExp(phrase)}\\b`, 'i').exec(text);
const SENTENCE_END = /[.!?]+(\s+|$)/g;

/** Chỉ số câu (đếm từ 0) chứa vị trí `offset`, và khoảng ký tự của câu đó. */
function sentenceAt(text: string, offset: number): { index: number; start: number; end: number } {
  let index = 0;
  let start = 0;
  for (const m of text.matchAll(SENTENCE_END)) {
    const end = m.index! + m[0].length;
    if (offset < end) return { index, start, end: m.index! + m[0].trimEnd().length };
    index += 1;
    start = end;
  }
  return { index, start, end: text.length };
}

/** Tiêu đề tối đa (openapi `maxLength: 100`, API-56) và số từ đầu bài server giả gửi làm `excerpt`. */
const TITLE_MAX = 100;
const EXCERPT_WORDS_SENT = 20;

const invalid = (field: string, message: string) => fail(422, 'VALIDATION_FAILED', { details: [{ field, message }] });

const writingSlice = (server: FakeServer) => server.slice<WritingState>('writing', () => ({ submissions: {}, rag: {}, suggestions: {} }));

/**
 * Bài giữ lại vì hết lượt chấm (`status` draft) vẫn là nháp ở backend: `WritingDraftService.delete` xóa nó
 * (`DELETE … WHERE grading_status = 'draft'`). Dùng cho `writing_draft_delete` của `/sync/push` giả. Trả true khi đã xóa.
 */
export function removeHeldWritingSubmission(server: FakeServer, userId: string, submissionId: string): boolean {
  const state = writingSlice(server);
  const sub = state.get().submissions[submissionId];
  if (!sub || sub.userId !== userId || sub.status !== 'draft') return false;
  const { [submissionId]: _removed, ...rest } = state.get().submissions;
  state.set({ ...state.get(), submissions: rest });
  return true;
}

export function registerWritingHandlers(server: FakeServer, deps: WritingHandlerDeps): void {
  const data = WRITING_FIXTURE;
  const state = writingSlice(server);
  // Nháp đồng bộ: cùng bảng `writing_submission` với bài nộp ở backend (nộp nháp với submissionId = draftId).
  const draftRows = writingDraftModel(server);
  const stats = learnerStats(server);
  const nowIso = () => new Date(server.now()).toISOString();

  const promptsForLearner = (topic: string) => {
    const level = deps.learnerLevel();
    return data.prompts.filter((p) => p.cefrLevel === level && p.topic.toLowerCase() === topic.trim().toLowerCase());
  };

  /**
   * Kịch bản longHistory: bài đã chấm dựng sẵn trong bộ nhớ (không ghi vào store), nộp ở các ngày trước nên không
   * tính vào lượt chấm hôm nay và không đánh dấu đề "Đã làm".
   */
  const seeded = new Map<string, StoredSubmission[]>();
  const seededFor = (userId: string): StoredSubmission[] => {
    if (!server.isScenario(WRITING_SCENARIOS.longHistory)) return [];
    const cached = seeded.get(userId);
    if (cached) return cached;
    const sources = ['bank', 'ai_generated', 'freeform'] as const;
    const list = Array.from({ length: LONG_HISTORY_COUNT }, (_, i): StoredSubmission => {
      const ms = server.now() - (i + 1) * 86_400_000;
      const promptSource = sources[i % sources.length]!;
      const prompt = data.prompts[i % data.prompts.length]!;
      const score = 40 + ((i * 7) % 55);
      const at = new Date(ms).toISOString();
      return {
        userId,
        submissionId: `5e000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
        promptSource,
        promptQuestionId: null,
        promptText: promptSource === 'freeform' ? null : prompt.text,
        title: promptSource === 'freeform' && i % 2 === 0 ? `Seeded essay ${i + 1}` : null,
        text: 'Every morning I walk to school with my friends and we talk about our plans for the weekend.',
        wordCount: 18,
        status: 'graded',
        receivedMs: ms,
        submittedAt: at,
        nextRetryAt: null,
        graded: {
          score,
          starsEarned: data.settings.starBands.find((b) => score >= b.minScore)?.stars ?? 0,
          criteria: data.grading.criteria,
          comment: data.grading.comment,
          rewrites: [],
          issues: [],
          suggestionIds: [],
          gradedAt: at,
        },
      };
    });
    seeded.set(userId, list);
    return list;
  };

  const userSubmissions = (userId: string) => [
    ...Object.values(state.get().submissions).filter((s) => s.userId === userId),
    ...seededFor(userId),
  ];

  /** Bài đã làm đề này (không tính nháp và bài chấm hỏng). */
  const hasDone = (userId: string, questionId: string) =>
    userSubmissions(userId).some((s) => s.promptQuestionId === questionId && s.status !== 'draft' && s.status !== 'failed');

  /** Lượt chấm đã dùng hôm nay: bài đã chấm và bài đang chờ chấm (openapi: chờ chấm cũng tính để không nộp vượt). */
  const usedToday = (userId: string) => {
    const today = localDay(server.now());
    return userSubmissions(userId).filter(
      (s) => s.submittedAt && localDay(Date.parse(s.submittedAt)) === today && ['pending', 'retry_queued', 'graded'].includes(s.status),
    ).length;
  };

  function grade(sub: StoredSubmission): Graded {
    const { criteria, comment } = data.grading;
    const score = criteria.task_achievement + criteria.coherence + criteria.vocabulary + criteria.grammar;
    const starsEarned = data.settings.starBands.find((b) => score >= b.minScore)?.stars ?? 0;

    const issues: Schemas['WritingIssue'][] = [];
    for (const template of data.grading.issues) {
      const m = findPhrase(sub.text, template.original);
      if (!m) continue;
      issues.push({
        issueId: server.nextId('a1000000'),
        sentenceIndex: sentenceAt(sub.text, m.index).index,
        startOffset: m.index,
        endOffset: m.index + m[0].length,
        original: m[0],
        suggestion: template.suggestion,
        category: template.category,
        severity: template.severity,
        explanationVi: template.explanationVi,
      });
    }

    // Câu viết lại: mỗi câu có lỗi, thay cụm sai bằng gợi ý (từ cuối lên để giữ vị trí).
    const rewrites: string[] = [];
    for (const index of [...new Set(issues.map((i) => i.sentenceIndex))]) {
      const inSentence = issues.filter((i) => i.sentenceIndex === index).sort((a, b) => b.startOffset - a.startOffset);
      const range = sentenceAt(sub.text, inSentence[0]!.startOffset);
      let sentence = sub.text.slice(range.start, range.end);
      for (const issue of inSentence) {
        const from = issue.startOffset - range.start;
        sentence = sentence.slice(0, from) + issue.suggestion + sentence.slice(issue.endOffset - range.start);
      }
      rewrites.push(sentence.trim());
    }

    const suggestionIds: string[] = [];
    for (const template of data.grading.vocabSuggestions) {
      if (suggestionIds.length >= data.settings.vocabSuggestionsMax || !findPhrase(sub.text, template.learnerForm)) continue;
      const suggestionId = server.nextId('b2000000');
      state.get().suggestions[suggestionId] = { ...template, suggestionId, userId: sub.userId, status: 'suggested', vocabId: null, reviewCardId: null };
      suggestionIds.push(suggestionId);
    }
    return { score, starsEarned, criteria, comment, rewrites, issues, suggestionIds, gradedAt: nowIso() };
  }

  /**
   * Chấm khi đã đủ thời gian chờ (bài pending) hoặc tới giờ chấm lại (bài retry_queued, A.14).
   * Kịch bản retryQueued: AI lỗi, hẹn chấm lại. Kịch bản gradeFailed: hết số lần thử → failed (dev: không chờ hẹn).
   */
  function settle(sub: StoredSubmission): StoredSubmission {
    const now = server.now();
    const due =
      sub.status === 'pending'
        ? now >= sub.receivedMs + data.settings.gradeDelayMs
        : sub.status === 'retry_queued' && sub.nextRetryAt !== null && now >= Date.parse(sub.nextRetryAt);
    if (!due) return sub;
    state.set(state.get()); // đánh dấu cần lưu: GET cũng đổi trạng thái bài
    if (server.isScenario(WRITING_SCENARIOS.gradeFailed)) {
      sub.status = 'failed';
      sub.nextRetryAt = null;
      return sub;
    }
    if (server.isScenario(WRITING_SCENARIOS.retryQueued)) {
      sub.status = 'retry_queued';
      sub.nextRetryAt = new Date(now + data.settings.retryDelayMinutes * 60_000).toISOString();
      return sub;
    }
    sub.graded = grade(sub);
    stats.record(sub.userId, 'writing', sub.submissionId, sub.graded.starsEarned);
    sub.status = 'graded';
    sub.nextRetryAt = null;
    return sub;
  }

  function toSubmissionDto(sub: StoredSubmission): WritingSubmissionDto {
    const g = sub.graded;
    return {
      submissionId: sub.submissionId,
      status: sub.status,
      promptSource: sub.promptSource,
      promptText: sub.promptText,
      title: sub.title ?? null,
      submittedText: sub.text,
      wordCount: sub.wordCount,
      score: g?.score ?? null,
      starsEarned: g?.starsEarned ?? null,
      ...(g ? { criteria: g.criteria } : {}),
      comment: g?.comment ?? null,
      rewrites: g?.rewrites ?? [],
      issues: g?.issues ?? [],
      vocabSuggestions: (g?.suggestionIds ?? []).map((id) => {
        const { userId: _userId, vocabId: _vocabId, reviewCardId: _reviewCardId, ...dto } = state.get().suggestions[id]!;
        return dto;
      }),
      submittedAt: sub.submittedAt,
      gradedAt: g?.gradedAt ?? null,
      nextRetryAt: sub.nextRetryAt,
    };
  }

  /** Đề đã có bài được chấm (backend đếm `doneCount` theo bài đã chấm). */
  const hasGraded = (userId: string, questionId: string) =>
    userSubmissions(userId).some((s) => s.promptQuestionId === questionId && settle(s).status === 'graded');

  server.on('GET /practice/writing/topics', (req) => {
    const level = deps.learnerLevel();
    if (!level) return fail(422, 'LEVEL_REQUIRED');
    if (server.isScenario(EMPTY_SCENARIO)) return reply<WritingTopicsDto>(200, []);
    const liked = deps.learnerInterests?.() ?? [];
    const groups = new Map<string, FixturePrompt[]>();
    for (const p of data.prompts.filter((x) => x.cefrLevel === level)) groups.set(p.topic, [...(groups.get(p.topic) ?? []), p]);
    const items: WritingTopicsDto = [...groups.entries()]
      .map(([topic, list]) => ({
        topic,
        promptCount: list.length,
        doneCount: list.filter((p) => hasGraded(req.userId!, p.questionId)).length,
        preferred: topicPreferenceRank(topic, liked) !== Number.POSITIVE_INFINITY,
      }))
      .sort((a, b) => topicPreferenceRank(a.topic, liked) - topicPreferenceRank(b.topic, liked) || a.topic.localeCompare(b.topic));
    return reply<WritingTopicsDto>(200, items);
  });

  server.on('GET /practice/writing/prompts', (req) => {
    const topic = req.query.get('topic');
    if (topic === null) return missingParam();
    // Như WritingPromptService.cleanTopic: rỗng hoặc quá 100 ký tự → 422 không details.
    if (!topic.trim() || topic.trim().length > 100) return fail(422, 'VALIDATION_FAILED');
    const rawLimit = intParam(req.query, 'limit', 10);
    if (rawLimit instanceof Response) return rawLimit;
    // Như WritingPromptService: limit ngoài 1..20 bị chặn vào khoảng, không báo lỗi.
    const limit = Math.min(Math.max(rawLimit, 1), 20);
    if (!deps.learnerLevel()) return fail(422, 'LEVEL_REQUIRED');
    if (server.isScenario(EMPTY_SCENARIO)) return reply<Schemas['WritingBankPrompt'][]>(200, []);
    const items = promptsForLearner(topic)
      .map((p) => ({ questionId: p.questionId, text: p.text, taskType: p.taskType, minWords: p.minWords, maxWords: p.maxWords, done: hasDone(req.userId!, p.questionId) }))
      .sort((a, b) => Number(a.done) - Number(b.done))
      .slice(0, limit);
    return reply<Schemas['WritingBankPrompt'][]>(200, items);
  });

  // API-54: hạn mức chấm hôm nay theo ngày của người học; bài chờ chấm cũng giữ một lượt.
  server.on('GET /practice/writing/quota', (req) => {
    const left = server.isScenario(WRITING_SCENARIOS.quotaExceeded) ? 0 : Math.max(0, data.settings.dailyLimit - usedToday(req.userId!));
    return reply<WritingQuotaDto>(200, { dailyGradingLimit: data.settings.dailyLimit, gradingsLeftToday: left, resetsAt: nextMidnightIso(server.now()) });
  });

  server.on('POST /practice/writing/prompts/generate', (req) => {
    const body = (req.body ?? {}) as Partial<Schemas['GenerateWritingPromptRequest']>;
    if (!body.topic?.trim()) return invalid('topic', 'required');
    if (!deps.learnerLevel()) return fail(422, 'LEVEL_REQUIRED');
    const userId = req.userId!;
    const today = localDay(server.now());
    const aiUsed = Object.values(state.get().rag).filter((r) => r.userId === userId && r.issuedDay === today).length;
    const noPrompt = server.isScenario(WRITING_SCENARIOS.noPrompt);
    const fallbackReason = server.isScenario(WRITING_SCENARIOS.aiFallback) || noPrompt
      ? 'TIMEOUT'
      : aiUsed >= data.settings.aiPromptDailyLimit
        ? 'DAILY_LIMIT'
        : null;

    if (fallbackReason) {
      // Kịch bản noPrompt: AI lỗi và kho không có đề cho chủ đề + trình độ (như `WritingPromptService.generate`).
      const candidates = noPrompt ? [] : promptsForLearner(body.topic);
      const prompt = candidates.find((p) => !hasDone(userId, p.questionId)) ?? candidates[0];
      if (!prompt) return fail(404, 'NO_PROMPT_AVAILABLE');
      return reply<Schemas['WritingPromptChoice']>(200, {
        promptSource: 'bank',
        ragCacheId: null,
        questionId: prompt.questionId,
        promptText: prompt.text,
        taskType: prompt.taskType,
        minWords: prompt.minWords,
        maxWords: prompt.maxWords,
        cacheHit: false,
        fallbackReason,
      });
    }

    const ai = data.aiPrompt;
    const ragCacheId = server.nextId('7c000000');
    state.get().rag[ragCacheId] = { userId, promptText: ai.promptText, minWords: ai.minWords, maxWords: ai.maxWords, issuedDay: today };
    return reply<Schemas['WritingPromptChoice']>(200, {
      promptSource: 'ai_generated',
      ragCacheId,
      questionId: null,
      promptText: ai.promptText,
      taskType: body.taskType ?? ai.taskType,
      minWords: ai.minWords,
      maxWords: ai.maxWords,
      cacheHit: false,
      fallbackReason: null,
    });
  });

  server.on('POST /practice/writing/submissions', (req) => submit(req));

  function submit(req: FakeRequest): Response {
    const body = (req.body ?? {}) as Partial<WritingSubmitRequestDto>;
    const userId = req.userId!;
    if (typeof body.submissionId !== 'string' || !body.submissionId) return invalid('submissionId', 'required');
    if (typeof body.text !== 'string') return invalid('text', 'required');
    if (!['bank', 'ai_generated', 'freeform'].includes(body.promptSource ?? '')) return invalid('promptSource', 'invalid');

    const existing = state.get().submissions[body.submissionId];
    if (existing && existing.userId !== userId) return fail(409, 'SUBMISSION_ID_CONFLICT');
    // Gửi lại cùng id: trả trạng thái hiện tại, không nộp lần hai (trừ bài nháp do hết lượt).
    if (existing && existing.status !== 'draft') {
      const status = settle(existing).status as Schemas['WritingSubmitResult']['status'];
      return reply<Schemas['WritingSubmitResult']>(202, { submissionId: existing.submissionId, status });
    }

    let promptText: string | null = null;
    let range = { minWords: data.settings.freeformMinWords, maxWords: data.settings.freeformMaxWords };
    if (body.promptSource === 'bank') {
      if (!body.promptQuestionId) return invalid('promptQuestionId', 'required for bank');
      const prompt = data.prompts.find((p) => p.questionId === body.promptQuestionId);
      if (!prompt) return fail(404, 'PROMPT_NOT_FOUND');
      promptText = prompt.text;
      range = { minWords: prompt.minWords, maxWords: prompt.maxWords };
    } else if (body.promptSource === 'ai_generated') {
      if (!body.ragCacheId) return invalid('ragCacheId', 'required for ai_generated');
      const rag = state.get().rag[body.ragCacheId];
      if (!rag || rag.userId !== userId) return fail(404, 'PROMPT_NOT_FOUND');
      promptText = rag.promptText;
      range = { minWords: rag.minWords, maxWords: rag.maxWords };
    }

    // API-56: tiêu đề chỉ cho bài tự do, tối đa 100 ký tự.
    let title: string | null = null;
    if (body.promptSource === 'freeform' && body.title != null) {
      if (typeof body.title !== 'string' || body.title.length > TITLE_MAX) return invalid('title', 'max 100 characters');
      title = body.title.trim() || null;
    }

    // Như backend (`command.text().strip()`): bài nộp được cắt khoảng trắng đầu cuối trước khi lưu.
    const text = body.text.trim();
    const wordCount = countWords(text);
    if (wordCount < range.minWords || wordCount > range.maxWords) {
      return fail(422, 'WORD_COUNT_OUT_OF_RANGE', { details: { wordCount, ...range } });
    }

    // API-91, như `WritingSubmissionService.submit`: nháp bị xóa ở máy khác đúng lúc đang nộp thì không còn dòng nào, trả 409
    // DRAFT_DELETED, bài chưa được nộp. Kịch bản xóa nháp cùng id trên server rồi báo lỗi; nộp lại cùng id thì như bài mới.
    if (server.isScenario(WRITING_SCENARIOS.draftDeleted) && draftRows.remove(userId, body.submissionId)) {
      return fail(409, 'DRAFT_DELETED', { message: 'Draft was deleted while it was being submitted' });
    }

    const now = server.now();
    const sub: StoredSubmission = {
      userId,
      submissionId: body.submissionId,
      promptSource: body.promptSource!,
      promptQuestionId: body.promptSource === 'bank' ? body.promptQuestionId! : null,
      promptText,
      title,
      text,
      wordCount,
      status: 'pending',
      receivedMs: now,
      submittedAt: new Date(now).toISOString(),
      nextRetryAt: null,
      graded: null,
    };

    if (server.isScenario(WRITING_SCENARIOS.quotaExceeded) || usedToday(userId) >= data.settings.dailyLimit) {
      state.get().submissions[sub.submissionId] = { ...sub, status: 'draft', submittedAt: null };
      // Backend: bài giữ lại là chính dòng nháp cùng id, không thêm dòng thứ hai (GAP-142).
      draftRows.hold(userId, {
        id: sub.submissionId,
        promptSource: sub.promptSource,
        promptQuestionId: sub.promptQuestionId,
        ragCacheId: body.promptSource === 'ai_generated' ? (body.ragCacheId ?? null) : null,
        promptText,
        title,
        text,
      });
      return fail(429, 'WRITING_QUOTA_EXCEEDED', {
        details: { submissionId: sub.submissionId, status: 'draft', dailyLimit: data.settings.dailyLimit, resetsAt: nextMidnightIso(now) },
      });
    }
    state.get().submissions[sub.submissionId] = sub;
    // Dòng nháp cùng id thành bài nộp: không còn là nháp.
    draftRows.remove(userId, sub.submissionId);
    return reply<Schemas['WritingSubmitResult']>(202, { submissionId: sub.submissionId, status: 'pending' });
  }

  server.on('GET /practice/writing/submissions/{submissionId}', (req) => {
    const id = req.params.submissionId!;
    const sub = state.get().submissions[id] ?? seededFor(req.userId!).find((x) => x.submissionId === id);
    if (!sub || sub.userId !== req.userId) return fail(404, 'SUBMISSION_NOT_FOUND');
    return reply(200, toSubmissionDto(settle(sub)));
  });

  server.on('GET /practice/writing/history', (req) => {
    const page = intParam(req.query, 'page', 1);
    if (page instanceof Response) return page;
    const limit = intParam(req.query, 'limit', 20);
    if (limit instanceof Response) return limit;
    if (page < 1) return invalid('page', 'must be >= 1');
    if (limit < 1 || limit > 100) return invalid('limit', 'must be 1-100');
    const all = server.isScenario(EMPTY_SCENARIO)
      ? []
      : userSubmissions(req.userId!)
          .map(settle)
          .filter((s) => s.status !== 'draft')
          .sort((a, b) => b.receivedMs - a.receivedMs);
    const graded = all.filter((s) => s.graded);
    const categories = new Map<string, number>();
    for (const issue of graded.flatMap((s) => s.graded!.issues).filter((i) => i.severity === 'error')) categories.set(issue.category, (categories.get(issue.category) ?? 0) + 1);
    return reply<WritingHistoryPageDto>(200, {
      items: all.slice((page - 1) * limit, page * limit).map((s) => ({
        submissionId: s.submissionId,
        status: s.status as WritingHistoryPageDto['items'][number]['status'],
        promptSource: s.promptSource,
        promptText: s.promptText,
        title: s.title ?? null,
        excerpt: s.promptSource === 'freeform' ? s.text.trim().split(/\s+/).slice(0, EXCERPT_WORDS_SENT).join(' ') : null,
        wordCount: s.wordCount,
        score: s.graded?.score ?? null,
        starsEarned: s.graded?.starsEarned ?? null,
        submittedAt: s.submittedAt,
        gradedAt: s.graded?.gradedAt ?? null,
      })),
      scoreTrend: [...graded]
        .sort((a, b) => a.graded!.gradedAt.localeCompare(b.graded!.gradedAt) || a.receivedMs - b.receivedMs)
        .slice(-limit)
        .map((s) => ({ submissionId: s.submissionId, gradedAt: s.graded!.gradedAt, score: s.graded!.score })),
      topIssueCategories: [...categories].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count).slice(0, 3),
      page,
      limit,
      total: all.length,
    });
  });

  server.on('POST /practice/writing/vocab-suggestions/{suggestionId}/add', (req) => {
    const suggestion = state.get().suggestions[req.params.suggestionId!];
    if (!suggestion || suggestion.userId !== req.userId) return fail(404, 'SUGGESTION_NOT_FOUND');
    if (server.isScenario(WRITING_SCENARIOS.vocabFailed)) return fail(503, 'SERVICE_UNAVAILABLE');
    // Kịch bản dev: máy khác đã bỏ qua từ này trước.
    if (server.isScenario(WRITING_SCENARIOS.vocabConflict) && suggestion.status === 'suggested') suggestion.status = 'dismissed';
    if (suggestion.status === 'dismissed') return fail(409, 'SUGGESTION_DISMISSED');
    if (suggestion.status === 'suggested') {
      suggestion.status = 'added';
      suggestion.vocabId = server.nextId('7e500000');
      suggestion.reviewCardId = server.nextId('7e600000');
    }
    return reply(200, {
      suggestionId: suggestion.suggestionId,
      status: suggestion.status as 'added' | 'auto_added',
      vocabId: suggestion.vocabId!,
      reviewCardId: suggestion.reviewCardId,
    });
  });

  // Bỏ qua từ gợi ý. Đã thêm (kể cả tự thêm) thì không bỏ qua được → 409.
  server.on('POST /practice/writing/vocab-suggestions/{suggestionId}/dismiss', (req) => {
    const suggestion = state.get().suggestions[req.params.suggestionId!];
    if (!suggestion || suggestion.userId !== req.userId) return fail(404, 'SUGGESTION_NOT_FOUND');
    if (server.isScenario(WRITING_SCENARIOS.vocabFailed)) return fail(503, 'SERVICE_UNAVAILABLE');
    // Kịch bản dev: máy khác đã thêm từ này trước.
    if (server.isScenario(WRITING_SCENARIOS.vocabConflict) && suggestion.status === 'suggested') {
      suggestion.status = 'added';
      suggestion.vocabId = server.nextId('7e500000');
      suggestion.reviewCardId = server.nextId('7e600000');
      state.set(state.get());
    }
    if (suggestion.status === 'added' || suggestion.status === 'auto_added') return fail(409, 'SUGGESTION_ALREADY_ADDED');
    if (suggestion.status !== 'dismissed') {
      suggestion.status = 'dismissed';
      state.set(state.get());
    }
    return reply<DismissResponse>(200, { suggestionId: suggestion.suggestionId, status: 'dismissed' });
  });

  for (const [id, description] of [
    [WRITING_SCENARIOS.quotaExceeded, 'Writing: hết lượt chấm hôm nay (429)'],
    [WRITING_SCENARIOS.aiFallback, 'Writing: AI tạo đề lỗi, trả đề có sẵn'],
    [WRITING_SCENARIOS.noPrompt, 'Writing: AI tạo đề lỗi và kho không có đề cho chủ đề này (404 NO_PROMPT_AVAILABLE)'],
    [WRITING_SCENARIOS.retryQueued, 'Writing: AI chấm lỗi, hẹn chấm lại'],
    [WRITING_SCENARIOS.gradeFailed, 'Writing: chấm hỏng hết số lần thử (failed, hoàn lượt)'],
    [WRITING_SCENARIOS.vocabConflict, 'Writing: từ gợi ý đã được đổi ở máy khác (409)'],
    [WRITING_SCENARIOS.vocabFailed, 'Writing: thêm/bỏ qua từ gợi ý lỗi (503)'],
    [WRITING_SCENARIOS.draftDeleted, 'Writing: nháp bị xóa ở máy khác đúng lúc nộp (409 DRAFT_DELETED)'],
    [WRITING_SCENARIOS.longHistory, `Writing: thêm ${LONG_HISTORY_COUNT} bài đã chấm vào lịch sử (thấy tải trang)`],
  ] as const) {
    server.defineScenario({ id, description });
  }
}
