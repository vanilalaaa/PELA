import { describe, expect, it } from 'vitest';
import type { HomeSummaryDto } from '../../../core/infrastructure/http/contractTypes';
import { toHomeSummary } from './homeMappers';

const dto: HomeSummaryDto = {
  cefrLevel: 'A2',
  starTotal: 10,
  currentStreak: 2,
  dueReviewCount: 3,
  unreadNotificationCount: 0,
  vocabulary: { done: 4, total: 9 },
  continueLesson: null,
};

describe('toHomeSummary: tổng quan (API-79)', () => {
  it('giữ đúng overall server trả, không tính lại', () => {
    expect(toHomeSummary({ ...dto, overall: { done: 1, total: 3 } }).overall).toEqual({ done: 1, total: 3 });
  });
  it('overall null (cấp chưa có Topic) hoặc thiếu (server cũ) → null', () => {
    expect(toHomeSummary({ ...dto, overall: null }).overall).toBeNull();
    expect(toHomeSummary(dto).overall).toBeNull();
  });
});
