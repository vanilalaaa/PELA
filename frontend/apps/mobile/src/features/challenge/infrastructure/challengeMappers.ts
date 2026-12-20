import type { Schemas, paths } from '@pela/api-contract';
import type { ChallengeQuestion, ChallengeResult, ChallengeSession, PracticeHub, ReviewWord } from '../application/types';

type HubDto = paths['/practice/hub']['get']['responses'][200]['content']['application/json'];
type ChallengeItemDto = Schemas['ChallengeSession']['items'][number];
type ChallengeSessionDto = Schemas['ChallengeSession'];
type ResultDto = paths['/challenge/{sessionId}/complete']['post']['responses'][200]['content']['application/json'];

const toReviewWord = (dto: Schemas['ChallengeReviewWord']): ReviewWord => ({ word: dto.word, meaning: dto.meaning });

const toQuestion = (dto: ChallengeItemDto): ChallengeQuestion => ({
  itemId: dto.itemId,
  position: dto.position,
  vocabId: dto.vocabId,
  type: dto.type,
  source: dto.source,
  prompt: dto.prompt,
  options: dto.options,
  hint: dto.hint ?? null,
  answerLength: dto.answerLength ?? null,
  audioUrl: dto.audioUrl ?? null,
  correctAnswer: dto.correctAnswer,
  word: {
    word: dto.word.word,
    meaning: dto.word.meaning,
    ipa: dto.word.ipa ?? null,
    partOfSpeech: dto.word.partOfSpeech ?? null,
    exampleSentence: dto.word.exampleSentence ?? null,
    exampleMeaning: dto.word.exampleMeaning ?? null,
  },
});

export const toChallengeSession = (dto: ChallengeSessionDto): ChallengeSession => ({
  sessionId: dto.sessionId,
  type: dto.type,
  challengeDate: dto.challengeDate,
  status: dto.status,
  starsEarned: dto.starsEarned ?? null,
  maxStars: dto.maxStars,
  correctCount: dto.correctCount ?? null,
  totalCount: dto.totalCount,
  items: [...dto.items].sort((a, b) => a.position - b.position).map(toQuestion),
  // API-60: phiên đã xong thì server trả từ cần ôn lại; chưa xong là null.
  ...(dto.reviewWords ? { reviewWords: dto.reviewWords.map(toReviewWord) } : {}),
});

export const toChallengeResult = (dto: ResultDto): ChallengeResult => ({
  sessionId: dto.sessionId,
  type: dto.type,
  correctCount: dto.correctCount,
  totalCount: dto.totalCount,
  starsEarned: dto.starsEarned,
  maxStars: dto.maxStars,
  currentStreak: dto.currentStreak,
  reviewCardsUpdated: dto.reviewCardsUpdated,
  alreadyCompleted: dto.alreadyCompleted,
  reviewWords: dto.reviewWords.map(toReviewWord),
});

const toToday = (dto: Schemas['TodayChallenge']): PracticeHub['challenge'] => ({
  date: dto.date,
  type: dto.type,
  sessionId: dto.sessionId ?? null,
  status: dto.status,
  questionCount: dto.questionCount,
  answeredCount: dto.answeredCount,
  starsEarned: dto.starsEarned ?? null,
  maxStars: dto.maxStars,
  nextWeeklyDate: dto.nextWeeklyDate,
});

export const toPracticeHub = (dto: HubDto): PracticeHub => ({ challenge: toToday(dto.challenge), dueReviewCount: dto.dueReviewCount });
