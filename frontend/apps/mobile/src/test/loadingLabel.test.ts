import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import en from '../core/infrastructure/i18n/locales/en.json';
import vi from '../core/infrastructure/i18n/locales/vi.json';

/**
 * Nhãn đọc màn hình của khối đang tải: "Đang tải lộ trình" chỉ ở Trang chủ và Lộ trình; lúc nộp bài Lesson và Challenge
 * đọc "Đang nộp bài" (trước đây mọi màn đều đọc "Đang tải lộ trình").
 */
const SRC = join(__dirname, '..');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : [];
  });
const source = (rel: string) => readFileSync(join(SRC, rel), 'utf8');

describe('nhãn đang tải', () => {
  it.each([
    ['vi', vi],
    ['en', en],
  ] as const)('%s: có nhãn nộp bài riêng, khác nhãn tải lộ trình và nhãn tải chung', (_, d) => {
    for (const label of [d.lesson.submitting, d.challenge.submitting]) {
      expect(label).toBeTruthy();
      expect(label).not.toBe(d.learning.state.loading);
      expect(label).not.toBe(d.common.loading);
    }
  });

  it('mặc định của LearningStateView là nhãn tải chung', () => {
    expect(source('features/roadmap/presentation/LearningStates.tsx')).toContain("accessibilityLabel={loadingLabel ?? t('common.loading')}");
  });

  it('chỉ Trang chủ và Lộ trình dùng nhãn "Đang tải lộ trình"', () => {
    const users = files(SRC)
      .filter((f) => !f.endsWith('LearningStates.tsx') && readFileSync(f, 'utf8').includes("'learning.state.loading'"))
      .map((f) => f.slice(SRC.length + 1).replaceAll('\\', '/'))
      .sort();
    expect(users).toEqual(['features/home/presentation/HomeScreen.tsx', 'features/roadmap/presentation/RoadmapScreen.tsx']);
  });

  it('màn Lesson và Challenge lúc nộp bài đọc "Đang nộp bài"', () => {
    expect(source('features/lesson/presentation/LessonScreen.tsx')).toContain(`<LearningStateView kind="loading" loadingLabel={t('lesson.submitting')} />`);
    expect(source('features/challenge/presentation/ChallengeScreen.tsx')).toContain(`<LearningStateView kind="loading" loadingLabel={t('challenge.submitting')} />`);
  });
});
