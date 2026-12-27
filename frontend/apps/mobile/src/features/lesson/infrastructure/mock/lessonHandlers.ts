import { starsForSession, starsToAward } from '@pela/domain';
import type { CefrLevel } from '../../../../domain/types';
import { fail, noContent, reply, stableStringify, type FakeServer } from '../../../../core/infrastructure/fakeServer';
import { learnerStats } from '../../../../core/infrastructure/fakeServer/learnerStats';
import { LEARNING_SCENARIOS, LEARNING_SETTINGS, type LearningModel } from '../../../../core/infrastructure/fakeServer/learningModel';
import type { LessonCompleteDto, LessonDto, LessonQuestionDto } from '../../../../core/infrastructure/http/contractTypes';

/**
 * `GET /lessons/{id}`, `PUT …/progress`, `POST …/complete` của server giả (UC-06, BR-21, BR-23, BR-36). Câu hỏi sinh theo
 * luật (`generateItems`, seed = lessonId) từ từ vựng seed; chấm lại từ đáp án thô, sao theo `star.bands`, làm lại chỉ cộng
 * phần tăng; gửi lại cùng `sessionId` trả kết quả cũ (`duplicate`). `wordInfo` của câu theo API-62.
 */

export interface LessonHandlerDeps {
  learnerLevel: () => CefrLevel | null | Promise<CefrLevel | null>;
  model: LearningModel;
}

const typed = (type: string) => type === 'spelling' || type === 'fill_blank';

export function registerLessonHandlers(server: FakeServer, deps: LessonHandlerDeps): void {
  const stats = learnerStats(server);
  const bands = LEARNING_SETTINGS.starBands;

  const statusOf = async (userId: string, lessonId: string) => {
    const level = (await deps.learnerLevel())!;
    const lesson = deps.model.lessonById(lessonId)!;
    const view = deps.model.topicView(userId, lesson.topicId, level);
    return { view, status: view.lessons.find((l) => l.lesson.lessonId === lessonId)!.status };
  };

  server.on('GET /lessons/{lessonId}', async (req) => {
    if (!(await deps.learnerLevel())) return fail(409, 'ONBOARDING_INCOMPLETE');
    const lessonId = req.params.lessonId!;
    const lesson = deps.model.lessonById(lessonId);
    if (!lesson) return fail(404, 'LESSON_NOT_FOUND');
    const userId = req.userId!;
    const { view, status } = await statusOf(userId, lessonId);
    const content = deps.model.lessonItems(lessonId);
    const progress = view.lessons.find((l) => l.lesson.lessonId === lessonId)?.progress;
    const items: LessonDto['items'] = content.order.map((slot) => {
      if (slot.kind === 'card') {
        const { itemId, word } = content.cards[slot.index]!;
        return {
          kind: 'card',
          itemId,
          vocab: {
            vocabId: word.vocabId,
            word: word.word,
            meaning: word.meaning,
            partOfSpeech: word.partOfSpeech,
            ipa: word.ipa,
            exampleSentence: word.exampleSentence,
            exampleMeaning: word.exampleMeaning,
            audioUrl: content.vocab[slot.index]!.audioUrl,
            imageUrl: null,
          },
        };
      }
      const q = content.questions[slot.index]!;
      const word = content.cards[slot.index]!.word;
      const question: LessonQuestionDto = {
        questionId: q.questionId,
        vocabId: q.vocabId,
        type: q.type,
        prompt: q.prompt,
        options: q.options,
        hint: q.hint,
        answerLength: q.answerLength,
        correctAnswer: q.correctAnswer,
        // API-62: như backend, chỉ trả dữ liệu của từ; app tự ghép câu giải thích.
        wordInfo: {
          word: word.word,
          meaning: word.meaning,
          partOfSpeech: word.partOfSpeech,
          ipa: word.ipa,
          exampleSentence: word.exampleSentence,
          exampleMeaning: word.exampleMeaning,
        },
      };
      return { kind: 'question', itemId: q.questionId, question };
    });
    const body: LessonDto = {
      lessonId,
      topicId: lesson.topicId,
      topicName: view.topic.name,
      topicOrder: view.topic.orderIndex,
      lessonOrder: lesson.orderIndex,
      lessonCount: view.lessons.length,
      status,
      bestStars: progress?.stars ?? null,
      maxIncorrectAttempts: LEARNING_SETTINGS.maxIncorrectAttempts,
      starBands: bands.map((minPercent, i) => ({ minPercent, stars: i + 1 })),
      items,
    };
    return reply(200, body);
  });

  server.on('PUT /lessons/{lessonId}/progress', async (req) => {
    const lessonId = req.params.lessonId!;
    if (!deps.model.lessonById(lessonId)) return fail(404, 'LESSON_NOT_FOUND');
    if ((await statusOf(req.userId!, lessonId)).status === 'locked') return fail(409, 'LESSON_LOCKED');
    return noContent();
  });

  server.on('POST /lessons/{lessonId}/complete', async (req) => {
    const lessonId = req.params.lessonId!;
    const lesson = deps.model.lessonById(lessonId);
    if (!lesson) return fail(404, 'LESSON_NOT_FOUND');
    const body = req.body as { sessionId?: string; answers?: { questionId: string; answer?: string | null; attemptNo: number }[] } | undefined;
    if (!body?.sessionId || !Array.isArray(body.answers)) {
      return fail(422, 'VALIDATION_FAILED', { details: [{ field: body?.sessionId ? 'answers' : 'sessionId', message: 'required' }] });
    }
    if (server.isScenario(LEARNING_SCENARIOS.lessonSessionExpired)) return fail(422, 'OFFLINE_SESSION_EXPIRED');
    const userId = req.userId!;
    const user = deps.model.write(userId);
    const hash = stableStringify({ lessonId, body });
    const seen = user.sessions[body.sessionId];
    if (seen) return seen.hash === hash ? reply(200, { ...seen.result, duplicate: true }) : fail(409, 'SESSION_ID_CONFLICT', { details: { id: body.sessionId } });
    const { view, status } = await statusOf(userId, lessonId);
    if (status === 'locked') return fail(409, 'LESSON_LOCKED');

    const { questions } = deps.model.lessonItems(lessonId);
    if (server.isScenario(LEARNING_SCENARIOS.lessonIncomplete)) return fail(422, 'LESSON_INCOMPLETE', { details: { total: questions.length, unresolved: 1 } });
    const byQuestion = new Map<string, { answer: string; attemptNo: number }[]>();
    for (const a of body.answers) byQuestion.set(a.questionId, [...(byQuestion.get(a.questionId) ?? []), { answer: a.answer ?? '', attemptNo: a.attemptNo }]);
    const isRight = (type: string, expected: string, value: string) => (typed(type) ? value.trim().toLowerCase() === expected.toLowerCase() : value === expected);
    let unresolved = 0;
    let correctCount = 0;
    const wrongVocab = new Set<string>();
    for (const q of questions) {
      const given = (byQuestion.get(q.questionId) ?? []).sort((a, b) => a.attemptNo - b.attemptNo);
      const firstRight = given[0] ? isRight(q.type, q.correctAnswer, given[0].answer) : false;
      const anyRight = given.some((g) => isRight(q.type, q.correctAnswer, g.answer));
      const wrongCount = given.filter((g) => !isRight(q.type, q.correctAnswer, g.answer)).length;
      if (!anyRight && wrongCount < LEARNING_SETTINGS.maxIncorrectAttempts) unresolved += 1;
      if (firstRight) correctCount += 1;
      else wrongVocab.add(q.vocabId);
    }
    if (unresolved > 0) return fail(422, 'LESSON_INCOMPLETE', { details: { total: questions.length, unresolved } });

    const previousBest = view.lessons.find((l) => l.lesson.lessonId === lessonId)?.progress?.stars ?? null;
    const starsEarned = starsForSession({ kind: 'lesson', correctCount, totalCount: questions.length }, bands);
    const starsAdded = starsToAward(previousBest, starsEarned);
    if (previousBest === null || starsEarned > previousBest) user.lessons[lessonId] = { stars: starsEarned, correct: correctCount, total: questions.length };
    stats.record(userId, 'lesson', body.sessionId, starsAdded);
    const result = {
      sessionId: body.sessionId,
      lessonId,
      correctCount,
      totalCount: questions.length,
      starsEarned,
      previousBest: previousBest ?? 0,
      starsAdded,
      errorWordCount: wrongVocab.size,
      currentStreak: stats.totals(userId).currentStreak,
      newBadgeIds: [],
      unlockedTopicIds: [],
    };
    user.sessions[body.sessionId] = { hash, result };
    deps.model.save();
    const out: LessonCompleteDto = { ...result, duplicate: false };
    return reply(200, out);
  });
}
