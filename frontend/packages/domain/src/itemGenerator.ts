import {
  compareCodeUnits,
  createMulberry32,
  deterministicQuestionId,
  shuffleWithRng,
  type SeededRng,
} from './prng';

/**
 * Bộ sinh câu hỏi luyện từ theo luật (Challenge.Generate.Rules, UC-06, UC-07, UC-21, UC-22, UC-03, UC-25)
 * và chấm đáp án tất định từ dữ liệu `vocabulary` (BR-23).
 *
 * Không gọi AI; chạy giống hệt trên thiết bị (offline) và trên server với cùng hạt giống (`seed`).
 * Bản Java tương ứng: `com.pela.shared.domain.generator.RuleBasedItemGenerator`.
 * Kiểm chứng chéo qua `@pela/fixtures/item-generator-cases.json`.
 */

export const GENERATOR_VERSION = 1;

export type GeneratedQuestionType = 'mcq' | 'fill_blank' | 'spelling' | 'listen_choose';

export type McqDirection = 'word_to_meaning' | 'meaning_to_word';

export const ALL_QUESTION_TYPES: readonly GeneratedQuestionType[] = [
  'mcq',
  'fill_blank',
  'spelling',
  'listen_choose',
];

export const ALL_MCQ_DIRECTIONS: readonly McqDirection[] = ['word_to_meaning', 'meaning_to_word'];

export interface VocabItemInput {
  vocabId: string;
  word: string;
  meaning: string;
  exampleSentence: string | null;
  audioUrl: string | null;
  topic: string | null;
  cefrLevel: string | null;
}

export interface TargetItemInput {
  vocab: VocabItemInput;
  source?: string | null;
}

export interface GeneratorConfig {
  allowedTypes?: readonly GeneratedQuestionType[];
  allowedMcqDirections?: readonly McqDirection[];
  optionCount?: number;
  spellingExtraLetters?: number;
}

export interface GeneratedItem {
  position: number;
  questionId: string;
  vocabId: string;
  type: GeneratedQuestionType;
  direction: McqDirection | null;
  source: string | null;
  prompt: string;
  options: string[];
  audioUrl: string | null;
  hint: string | null;
  answerLength: number | null;
  correctAnswer: string;
}

export interface GradableQuestionSpec {
  type: GeneratedQuestionType;
  direction?: McqDirection | null;
  options?: readonly string[];
}

type FormatVariant =
  | 'mcq:word_to_meaning'
  | 'mcq:meaning_to_word'
  | 'fill_blank'
  | 'spelling'
  | 'listen_choose';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const DEFAULT_OPTION_COUNT = 4;
const DEFAULT_SPELLING_EXTRA = 2;
const MIN_SPELLABLE_LEN = 2;
const MAX_SPELLABLE_LEN = 14;

function isAsciiLetterCode(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

/** Từ ghép chữ cái: chỉ gồm chữ cái ASCII A–Z, độ dài 2..14. */
export function isSpellableWord(word: string): boolean {
  const w = word.trim();
  if (w.length < MIN_SPELLABLE_LEN || w.length > MAX_SPELLABLE_LEN) return false;
  for (let i = 0; i < w.length; i++) {
    if (!isAsciiLetterCode(w.charCodeAt(i))) return false;
  }
  return true;
}

/**
 * Thay lần xuất hiện nguyên từ đầu tiên của `word` trong `exampleSentence` bằng `___`
 * (không phân biệt hoa thường, kiểm tra ranh giới chữ cái ASCII). Trả `null` nếu không tìm thấy.
 */
export function maskWordInSentence(exampleSentence: string | null, word: string): string | null {
  if (exampleSentence === null) return null;
  const s = exampleSentence.trim();
  const w = word.trim();
  if (s.length === 0 || w.length === 0 || w.length > s.length) return null;

  const sLower = s.toLowerCase();
  const wLower = w.toLowerCase();
  let from = 0;
  while (from <= s.length - w.length) {
    const idx = sLower.indexOf(wLower, from);
    if (idx < 0) return null;
    const leftOk = idx === 0 || !isAsciiLetterCode(s.charCodeAt(idx - 1));
    const rightIdx = idx + w.length;
    const rightOk = rightIdx === s.length || !isAsciiLetterCode(s.charCodeAt(rightIdx));
    if (leftOk && rightOk) {
      return `${s.slice(0, idx)}___${s.slice(rightIdx)}`;
    }
    from = idx + 1;
  }
  return null;
}

function hasNonBlank(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function nonBlankEqualIgnoreCase(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!hasNonBlank(a) || !hasNonBlank(b)) return false;
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function buildSortedUniquePool(
  targets: readonly TargetItemInput[],
  distractorPool: readonly VocabItemInput[],
): VocabItemInput[] {
  const combined: VocabItemInput[] = [...targets.map((t) => t.vocab), ...distractorPool];
  combined.sort((a, b) => compareCodeUnits(a.vocabId, b.vocabId));
  const unique: VocabItemInput[] = [];
  let lastId: string | null = null;
  for (const entry of combined) {
    if (entry.vocabId !== lastId) {
      unique.push(entry);
      lastId = entry.vocabId;
    }
  }
  return unique;
}

function buildMcqOptions(
  target: VocabItemInput,
  sortedPool: readonly VocabItemInput[],
  extractValue: (v: VocabItemInput) => string,
  optionCount: number,
  rng: SeededRng,
): string[] {
  const correct = extractValue(target).trim();
  const needed = Math.max(0, optionCount - 1);
  const seenKeys = new Set<string>([correct.toLowerCase()]);

  const targetWordKey = target.word.trim().toLowerCase();
  const targetMeaningKey = target.meaning.trim().toLowerCase();

  const tiers: [VocabItemInput[], VocabItemInput[], VocabItemInput[], VocabItemInput[]] = [[], [], [], []];
  for (const candidate of sortedPool) {
    if (candidate.vocabId === target.vocabId) continue;
    if (
      candidate.word.trim().toLowerCase() === targetWordKey ||
      candidate.meaning.trim().toLowerCase() === targetMeaningKey
    ) {
      continue;
    }
    const val = extractValue(candidate).trim();
    if (val.length === 0 || val.toLowerCase() === correct.toLowerCase()) continue;
    const sameTopic = nonBlankEqualIgnoreCase(candidate.topic, target.topic);
    const sameLevel = nonBlankEqualIgnoreCase(candidate.cefrLevel, target.cefrLevel);
    const tierIndex = sameTopic && sameLevel ? 0 : sameLevel ? 1 : sameTopic ? 2 : 3;
    tiers[tierIndex]!.push(candidate);
  }

  const picked: string[] = [];
  for (const tier of tiers) {
    if (picked.length >= needed) break;
    if (tier.length === 0) continue;
    const shuffled = shuffleWithRng(tier, rng);
    for (const candidate of shuffled) {
      const val = extractValue(candidate).trim();
      const key = val.toLowerCase();
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        picked.push(val);
        if (picked.length >= needed) break;
      }
    }
  }

  return shuffleWithRng([correct, ...picked], rng);
}

function buildSpellingOptions(word: string, extraCount: number, rng: SeededRng): string[] {
  const upper = word.trim().toUpperCase();
  const wordLetters: string[] = [];
  const present = new Set<string>();
  for (let i = 0; i < upper.length; i++) {
    const ch = upper.charAt(i);
    wordLetters.push(ch);
    present.add(ch);
  }

  const candidates: string[] = [];
  for (let i = 0; i < ALPHABET.length; i++) {
    const ch = ALPHABET.charAt(i);
    if (!present.has(ch)) candidates.push(ch);
  }

  const extras =
    extraCount > 0 && candidates.length > 0
      ? shuffleWithRng(candidates, rng).slice(0, Math.min(extraCount, candidates.length))
      : [];

  return shuffleWithRng([...wordLetters, ...extras], rng);
}

function eligibleVariantsFor(
  vocab: VocabItemInput,
  allowedTypes: ReadonlySet<GeneratedQuestionType>,
  allowedDirections: ReadonlySet<McqDirection>,
): FormatVariant[] {
  const variants: FormatVariant[] = [];
  if (allowedTypes.has('mcq')) {
    if (allowedDirections.has('word_to_meaning')) variants.push('mcq:word_to_meaning');
    if (allowedDirections.has('meaning_to_word')) variants.push('mcq:meaning_to_word');
  }
  if (allowedTypes.has('fill_blank') && maskWordInSentence(vocab.exampleSentence, vocab.word) !== null) {
    variants.push('fill_blank');
  }
  if (allowedTypes.has('spelling') && isSpellableWord(vocab.word)) {
    variants.push('spelling');
  }
  if (allowedTypes.has('listen_choose') && hasNonBlank(vocab.audioUrl)) {
    variants.push('listen_choose');
  }
  if (variants.length === 0) {
    variants.push(allowedDirections.has('meaning_to_word') && !allowedDirections.has('word_to_meaning')
      ? 'mcq:meaning_to_word'
      : 'mcq:word_to_meaning');
  }
  return variants;
}

/**
 * Sinh danh sách câu hỏi tất định từ danh sách từ mục tiêu (`targets`) và kho từ gây nhiễu (`distractorPool`).
 * Cùng `(seed, targets, tập distractorPool, config)` luôn cho ra mảng `GeneratedItem` giống hệt nhau.
 */
export function generateItems(
  seed: number,
  targets: readonly TargetItemInput[],
  distractorPool: readonly VocabItemInput[],
  config: GeneratorConfig = {},
): GeneratedItem[] {
  const normalizedSeed = seed | 0;
  const rng = createMulberry32(normalizedSeed);
  const allowedTypes = new Set<GeneratedQuestionType>(config.allowedTypes ?? ALL_QUESTION_TYPES);
  const allowedDirections = new Set<McqDirection>(config.allowedMcqDirections ?? ALL_MCQ_DIRECTIONS);
  const optionCount = config.optionCount ?? DEFAULT_OPTION_COUNT;
  const spellingExtra = config.spellingExtraLetters ?? DEFAULT_SPELLING_EXTRA;

  const sortedPool = buildSortedUniquePool(targets, distractorPool);
  const usedByVocab = new Map<string, Set<FormatVariant>>();
  const result: GeneratedItem[] = [];

  for (let idx = 0; idx < targets.length; idx++) {
    const targetInput = targets[idx]!;
    const vocab = targetInput.vocab;
    const position = idx + 1;
    const questionId = deterministicQuestionId(normalizedSeed, position);
    const source = targetInput.source ?? null;

    const eligible = eligibleVariantsFor(vocab, allowedTypes, allowedDirections);
    const used = usedByVocab.get(vocab.vocabId);
    const unused = used ? eligible.filter((v) => !used.has(v)) : eligible;
    const candidates = unused.length > 0 ? unused : eligible;
    const variant = candidates[rng.nextInt(candidates.length)]!;

    let nextUsed = used;
    if (!nextUsed) {
      nextUsed = new Set<FormatVariant>();
      usedByVocab.set(vocab.vocabId, nextUsed);
    }
    nextUsed.add(variant);

    const trimmedWord = vocab.word.trim();
    const trimmedMeaning = vocab.meaning.trim();
    const trimmedAudio = hasNonBlank(vocab.audioUrl) ? vocab.audioUrl.trim() : null;

    if (variant === 'mcq:word_to_meaning') {
      const options = buildMcqOptions(vocab, sortedPool, (v) => v.meaning, optionCount, rng);
      result.push({
        position,
        questionId,
        vocabId: vocab.vocabId,
        type: 'mcq',
        direction: 'word_to_meaning',
        source,
        prompt: trimmedWord,
        options,
        audioUrl: trimmedAudio,
        hint: null,
        answerLength: null,
        correctAnswer: trimmedMeaning,
      });
    } else if (variant === 'mcq:meaning_to_word') {
      const options = buildMcqOptions(vocab, sortedPool, (v) => v.word, optionCount, rng);
      result.push({
        position,
        questionId,
        vocabId: vocab.vocabId,
        type: 'mcq',
        direction: 'meaning_to_word',
        source,
        prompt: trimmedMeaning,
        options,
        audioUrl: null,
        hint: null,
        answerLength: null,
        correctAnswer: trimmedWord,
      });
    } else if (variant === 'fill_blank') {
      const masked = maskWordInSentence(vocab.exampleSentence, vocab.word)!;
      const options = buildMcqOptions(vocab, sortedPool, (v) => v.word, optionCount, rng);
      result.push({
        position,
        questionId,
        vocabId: vocab.vocabId,
        type: 'fill_blank',
        direction: null,
        source,
        prompt: masked,
        options,
        audioUrl: null,
        hint: trimmedMeaning,
        answerLength: null,
        correctAnswer: trimmedWord,
      });
    } else if (variant === 'spelling') {
      const options = buildSpellingOptions(trimmedWord, spellingExtra, rng);
      result.push({
        position,
        questionId,
        vocabId: vocab.vocabId,
        type: 'spelling',
        direction: null,
        source,
        prompt: trimmedMeaning,
        options,
        audioUrl: trimmedAudio,
        hint: null,
        answerLength: trimmedWord.length,
        correctAnswer: trimmedWord,
      });
    } else {
      const options = buildMcqOptions(vocab, sortedPool, (v) => v.word, optionCount, rng);
      result.push({
        position,
        questionId,
        vocabId: vocab.vocabId,
        type: 'listen_choose',
        direction: null,
        source,
        prompt: '',
        options,
        audioUrl: trimmedAudio,
        hint: null,
        answerLength: null,
        correctAnswer: trimmedWord,
      });
    }
  }

  return result;
}

/** Suy ra chiều câu MCQ khi payload cũ không ghi rõ `direction`. */
export function inferMcqDirection(
  direction: McqDirection | null | undefined,
  options: readonly string[],
  vocab: VocabItemInput,
): McqDirection {
  if (direction === 'word_to_meaning' || direction === 'meaning_to_word') return direction;
  const hasMeaning = options.includes(vocab.meaning.trim());
  const hasWord = options.includes(vocab.word.trim());
  if (hasWord && !hasMeaning) return 'meaning_to_word';
  return 'word_to_meaning';
}

/** Đáp án chuẩn suy trực tiếp từ bản ghi `vocabulary` (BR-23). */
export function expectedAnswerForVocab(
  spec: GradableQuestionSpec,
  vocab: VocabItemInput,
): string {
  if (spec.type === 'mcq') {
    const dir = inferMcqDirection(spec.direction, spec.options ?? [], vocab);
    return dir === 'meaning_to_word' ? vocab.word.trim() : vocab.meaning.trim();
  }
  return vocab.word.trim();
}

/**
 * Chấm đáp án thô dựa trên bản ghi `vocabulary` (BR-23):
 * - `fill_blank`, `spelling`: bỏ khoảng trắng hai đầu, không phân biệt hoa thường.
 * - `mcq`, `listen_choose`: khớp nguyên văn phương án chuẩn của từ vựng.
 */
export function gradeItemAnswer(
  spec: GradableQuestionSpec,
  vocab: VocabItemInput,
  userAnswer: string | null | undefined,
): boolean {
  if (userAnswer === null || userAnswer === undefined) return false;
  if (spec.type === 'fill_blank' || spec.type === 'spelling') {
    const expected = vocab.word.trim().toLowerCase();
    return expected.length > 0 && userAnswer.trim().toLowerCase() === expected;
  }
  return userAnswer === expectedAnswerForVocab(spec, vocab);
}

function hasDistinctNonEmptyOptions(options: readonly string[]): boolean {
  if (options.length === 0) return false;
  const seen = new Set<string>();
  for (const opt of options) {
    const trimmed = opt.trim();
    if (trimmed.length === 0) return false;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

/**
 * Kiểm tra payload câu hỏi do client gửi (khi offline) có nhất quán với bản ghi `vocabulary` trên server hay không:
 * phương án đúng phải thực sự nằm trong các phương án đã phát (BR-23).
 */
export function isPayloadConsistentWithVocab(
  spec: GradableQuestionSpec,
  vocab: VocabItemInput,
): boolean {
  const options = spec.options ?? [];
  const word = vocab.word.trim();
  const meaning = vocab.meaning.trim();
  if (word.length === 0 || meaning.length === 0) return false;

  if (spec.type === 'mcq') {
    if (!hasDistinctNonEmptyOptions(options)) return false;
    if (spec.direction === 'word_to_meaning') return options.includes(meaning);
    if (spec.direction === 'meaning_to_word') return options.includes(word);
    return options.includes(meaning) || options.includes(word);
  }

  if (spec.type === 'listen_choose') {
    return hasDistinctNonEmptyOptions(options) && options.includes(word);
  }

  if (spec.type === 'fill_blank') {
    if (options.length === 0) return true;
    return (
      hasDistinctNonEmptyOptions(options) &&
      options.some((o) => o.trim().toLowerCase() === word.toLowerCase())
    );
  }

  if (spec.type === 'spelling') {
    const needed = new Map<string, number>();
    const upperWord = word.toUpperCase();
    for (let i = 0; i < upperWord.length; i++) {
      const ch = upperWord.charAt(i);
      needed.set(ch, (needed.get(ch) ?? 0) + 1);
    }
    const available = new Map<string, number>();
    for (const opt of options) {
      const tile = opt.trim().toUpperCase();
      if (tile.length !== 1) return false;
      available.set(tile, (available.get(tile) ?? 0) + 1);
    }
    for (const [ch, count] of needed.entries()) {
      if ((available.get(ch) ?? 0) < count) return false;
    }
    return true;
  }

  return false;
}
