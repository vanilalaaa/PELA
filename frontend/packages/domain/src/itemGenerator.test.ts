import { describe, expect, it } from 'vitest';
import generatorCases from '@pela/fixtures/item-generator-cases.json';
import {
  GENERATOR_VERSION,
  createMulberry32,
  deterministicQuestionId,
  fnv1a32,
  generateItems,
  gradeItemAnswer,
  isPayloadConsistentWithVocab,
  isSpellableWord,
  maskWordInSentence,
  shuffleWithRng,
  type GeneratedItem,
  type GeneratedQuestionType,
  type GeneratorConfig,
  type McqDirection,
  type TargetItemInput,
  type VocabItemInput,
} from './index';

interface FixtureVocab {
  vocab_id: string;
  word: string;
  meaning: string;
  example_sentence: string | null;
  audio_url: string | null;
  topic: string | null;
  cefr_level: string | null;
}

interface FixtureItem {
  position: number;
  question_id: string;
  vocab_id: string;
  type: string;
  direction: string | null;
  source: string | null;
  prompt: string;
  options: string[];
  audio_url: string | null;
  hint: string | null;
  answer_length: number | null;
  correct_answer: string;
}

function toVocab(v: FixtureVocab): VocabItemInput {
  return {
    vocabId: v.vocab_id,
    word: v.word,
    meaning: v.meaning,
    exampleSentence: v.example_sentence,
    audioUrl: v.audio_url,
    topic: v.topic,
    cefrLevel: v.cefr_level,
  };
}

function toExpectedItem(i: FixtureItem): GeneratedItem {
  return {
    position: i.position,
    questionId: i.question_id,
    vocabId: i.vocab_id,
    type: i.type as GeneratedQuestionType,
    direction: i.direction as McqDirection | null,
    source: i.source,
    prompt: i.prompt,
    options: i.options,
    audioUrl: i.audio_url,
    hint: i.hint,
    answerLength: i.answer_length,
    correctAnswer: i.correct_answer,
  };
}

const catalogue = generatorCases.catalogue.map(toVocab);
const vocabById = new Map(catalogue.map((v) => [v.vocabId, v] as const));

describe('Seeded PRNG & FNV-1a test vectors', () => {
  it('generator version khớp fixture', () => {
    expect(GENERATOR_VERSION).toBe(generatorCases.generator_version);
  });

  for (const c of generatorCases.fnv1a_cases) {
    it(`fnv1a ${c.id}`, () => {
      expect(fnv1a32(c.input)).toBe(c.expected_seed);
    });
  }

  for (const c of generatorCases.prng_cases) {
    it(`mulberry32 & fisher-yates ${c.id} (seed=${c.seed})`, () => {
      const rng1 = createMulberry32(c.seed);
      expect(Array.from({ length: c.expected_uint32.length }, () => rng1.nextUint32())).toEqual(
        c.expected_uint32,
      );

      const rng2 = createMulberry32(c.seed);
      expect(c.bounds.map((b) => rng2.nextInt(b))).toEqual(c.expected_ints);

      const rng3 = createMulberry32(c.seed);
      expect(shuffleWithRng(c.shuffle_input, rng3)).toEqual(c.expected_shuffled);

      expect(deterministicQuestionId(c.seed, 1)).toBe(c.expected_uuid_pos_1);
      expect(deterministicQuestionId(c.seed, 2)).toBe(c.expected_uuid_pos_2);
    });
  }

  it('từ chối bound không hợp lệ', () => {
    const rng = createMulberry32(1);
    expect(() => rng.nextInt(0)).toThrow(RangeError);
    expect(() => rng.nextInt(-3)).toThrow(RangeError);
    expect(() => rng.nextInt(0x100001)).toThrow(RangeError);
  });
});

describe('Rule-based item generator & deterministic grader test vectors', () => {
  for (const c of generatorCases.mask_word_cases) {
    it(`maskWordInSentence ${c.id}`, () => {
      expect(maskWordInSentence(c.sentence, c.word)).toBe(c.expected);
    });
  }

  for (const c of generatorCases.spellable_cases) {
    it(`isSpellableWord("${c.word}") -> ${c.expected}`, () => {
      expect(isSpellableWord(c.word)).toBe(c.expected);
    });
  }

  for (const c of generatorCases.generation_cases) {
    it(`${c.id}: ${c.description}`, () => {
      const targets: TargetItemInput[] = c.targets.map((t) => ({
        vocab: vocabById.get(t.vocab_id)!,
        source: t.source,
      }));
      const poolIds = 'pool_vocab_ids' in c && Array.isArray(c.pool_vocab_ids) ? c.pool_vocab_ids : null;
      const pool = poolIds ? poolIds.map((id) => vocabById.get(id)!) : catalogue;
      const cfg: GeneratorConfig | undefined = c.config
        ? {
            allowedTypes: (c.config.allowed_types as GeneratedQuestionType[] | null) ?? undefined,
            allowedMcqDirections: (c.config.allowed_mcq_directions as McqDirection[] | null) ?? undefined,
            optionCount: c.config.option_count ?? undefined,
            spellingExtraLetters: c.config.spelling_extra_letters ?? undefined,
          }
        : undefined;

      const actual = generateItems(c.seed, targets, pool, cfg);
      const expected = c.expected_items.map(toExpectedItem);
      expect(actual).toEqual(expected);

      // Đảo thứ tự kho từ gây nhiễu vẫn ra đúng kết quả nhờ sắp xếp ổn định theo vocabId
      const reversedActual = generateItems(c.seed, targets, [...pool].reverse(), cfg);
      expect(reversedActual).toEqual(expected);

      // Mọi câu sinh ra đều nhất quán với từ vựng gốc và chấm đúng với correctAnswer
      for (const item of actual) {
        const vocab = vocabById.get(item.vocabId)!;
        expect(isPayloadConsistentWithVocab(item, vocab)).toBe(true);
        expect(gradeItemAnswer(item, vocab, item.correctAnswer)).toBe(true);
      }
    });
  }

  for (const c of generatorCases.grading_cases) {
    it(`grading & consistency ${c.id}`, () => {
      const vocab = vocabById.get(c.vocab_id)!;
      const spec = {
        type: c.type as GeneratedQuestionType,
        direction: (c.direction as McqDirection | null) ?? null,
        options: c.options,
      };
      expect(gradeItemAnswer(spec, vocab, c.user_answer)).toBe(c.expected_correct);
      expect(isPayloadConsistentWithVocab(spec, vocab)).toBe(c.expected_consistent);
    });
  }
});
