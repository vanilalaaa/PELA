import { describe, expect, it, vi } from 'vitest';
import { MAX_HISTORY_MONTHS, firstOfNextMonth, localDate, pendingStreakLength, resolvePendingStreak, streakMode, weekDays, weekMonths } from './streakUseCases';
import type { StreakRestore, StreakStatus } from './types';

const status = (over: Omit<Partial<StreakStatus>, 'restore'> & { restore?: Partial<StreakRestore> } = {}): StreakStatus => ({
  currentStreak: 5,
  longestStreak: 14,
  lastActiveDate: '2026-12-15',
  activeToday: false,
  ...over,
  restore: { available: false, missedDate: null, restoresUsed: 0, restoresPerMonth: 3, ...over.restore },
});

describe('streakMode', () => {
  it('đang có chuỗi → active', () => expect(streakMode(status())).toBe('active'));
  it('lỡ đúng 1 ngày còn lượt → restorable', () => expect(streakMode(status({ currentStreak: 0, restore: { available: true, missedDate: '2026-12-15' } }))).toBe('restorable'));
  it('lỡ đúng 1 ngày hết lượt → restoreExhausted', () =>
    expect(streakMode(status({ currentStreak: 0, restore: { available: false, missedDate: '2026-12-15', restoresUsed: 3 } }))).toBe('restoreExhausted'));
  it('chuỗi về 0 sau khi từng học → lost', () => expect(streakMode(status({ currentStreak: 0 }))).toBe('lost'));
  it('chưa từng học → none', () => expect(streakMode(status({ currentStreak: 0, longestStreak: 0, lastActiveDate: null }))).toBe('none'));
});

describe('weekDays', () => {
  // Thứ Tư 16/12/2026 → tuần 14/12 (T2) đến 20/12 (CN).
  it('bảy ngày T2 đến CN, ngày học done, hôm nay chưa học khi chuỗi còn là pending, ngày tới future', () => {
    const days = weekDays('2026-12-16', [{ date: '2026-12-14', kind: 'active' }, { date: '2026-12-15', kind: 'active' }], true);
    expect(days.map((d) => d.date)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    expect(days.map((d) => d.state)).toEqual(['done', 'done', 'pending', 'future', 'future', 'future', 'future']);
  });
  it('ngày qua không học là missed, ngày khôi phục là restored, hôm nay đã học là done', () => {
    const days = weekDays('2026-12-18', [{ date: '2026-12-15', kind: 'restored' }, { date: '2026-12-18', kind: 'active' }], true);
    expect(days.map((d) => d.state).slice(0, 5)).toEqual(['missed', 'restored', 'missed', 'missed', 'done']);
  });
  it('chuỗi đã đứt: hôm nay chưa học là today (không phải pending)', () => {
    expect(weekDays('2026-12-16', [], false)[2]?.state).toBe('today');
  });
  it('Chủ nhật vẫn thuộc tuần của thứ Hai trước đó', () => {
    const days = weekDays('2026-12-20', [], false);
    expect(days[0]?.date).toBe('2026-12-14');
    expect(days[6]?.date).toBe('2026-12-20');
  });
});

describe('firstOfNextMonth', () => {
  it('ngày 1 tháng sau, qua năm mới', () => {
    expect(firstOfNextMonth('2026-12-16')).toBe('2027-01-01');
    expect(firstOfNextMonth('2026-09-30')).toBe('2026-10-01');
  });
});

describe('localDate / weekMonths', () => {
  it('ngày theo giờ máy, có số 0 đứng đầu', () => {
    expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
  it('tuần nằm giữa hai tháng cần cả hai tháng', () => {
    expect(weekMonths('2026-12-31')).toEqual(['2026-12', '2027-01']);
    expect(weekMonths('2026-12-16')).toEqual(['2026-12']);
  });
});

describe('pendingStreakLength', () => {
  const history = (byMonth: Record<string, Array<[string, 'active' | 'restored']>>) =>
    vi.fn(async (month: string) => ({ month, days: (byMonth[month] ?? []).map(([date, kind]) => ({ date, kind })) }));

  it('đếm các ngày học liền ngay trước ngày lỡ, dừng ở chỗ đứt', async () => {
    // Lỡ 19/12; học 14 đến 18/12 (5 ngày), 12/12 học nhưng 13/12 trống.
    const get = history({
      '2026-12': [['2026-12-12', 'active'], ['2026-12-14', 'active'], ['2026-12-15', 'active'], ['2026-12-16', 'active'], ['2026-12-17', 'active'], ['2026-12-18', 'active']],
    });
    expect(await pendingStreakLength('2026-12-19', get)).toBe(5);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('ngày đã khôi phục nối chuỗi', async () => {
    const get = history({ '2026-12': [['2026-12-16', 'active'], ['2026-12-17', 'restored'], ['2026-12-18', 'active']] });
    expect(await pendingStreakLength('2026-12-19', get)).toBe(3);
  });

  it('không có ngày học liền trước thì 0', async () => {
    expect(await pendingStreakLength('2026-12-19', history({ '2026-12': [['2026-12-10', 'active']] }))).toBe(0);
  });

  it('chuỗi qua đầu tháng thì tải thêm tháng trước', async () => {
    const get = history({
      '2026-12': [['2026-12-01', 'active'], ['2026-12-02', 'active']],
      '2026-11': [['2026-11-29', 'active'], ['2026-11-30', 'active']],
    });
    expect(await pendingStreakLength('2026-12-03', get)).toBe(4);
    expect(get).toHaveBeenCalledWith('2026-11');
  });

  it('chuỗi qua cả năm mới', async () => {
    const get = history({
      '2027-01': [['2027-01-01', 'active']],
      '2026-12': [['2026-12-30', 'active'], ['2026-12-31', 'active']],
    });
    expect(await pendingStreakLength('2027-01-02', get)).toBe(3);
  });

  it('chạm giới hạn 6 tháng mà chuỗi chưa đứt thì null, không trả số bị cắt và chỉ gọi 6 lần', async () => {
    const get = vi.fn(async (month: string) => {
      const [y, m] = month.split('-').map(Number) as [number, number];
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      return { month, days: Array.from({ length: last }, (_, i) => ({ date: `${month}-${String(i + 1).padStart(2, '0')}`, kind: 'active' as const })) };
    });
    expect(await pendingStreakLength('2026-12-19', get)).toBeNull();
    expect(get).toHaveBeenCalledTimes(MAX_HISTORY_MONTHS);
  });
});

describe('resolvePendingStreak', () => {
  const never = vi.fn(async (month: string) => ({ month, days: [] }));
  const restore = (over: Partial<StreakRestore> = {}): StreakRestore => ({ available: true, missedDate: '2026-12-19', restoresUsed: 0, restoresPerMonth: 3, ...over });

  it('có restore.streakToRestore thì dùng, không gọi lịch sử', async () => {
    const get = vi.fn(never);
    expect(await resolvePendingStreak(restore({ streakToRestore: 33 }), get)).toBe(33);
    expect(get).not.toHaveBeenCalled();
  });
  it('streakToRestore = 0 vẫn là số server trả', async () => {
    expect(await resolvePendingStreak(restore({ streakToRestore: 0 }), vi.fn(never))).toBe(0);
  });
  it('thiếu streakToRestore thì tự đếm từ lịch sử', async () => {
    const get = vi.fn(async (month: string) => ({ month, days: [{ date: '2026-12-18', kind: 'active' as const }] }));
    expect(await resolvePendingStreak(restore(), get)).toBe(1);
    expect(get).toHaveBeenCalledTimes(1);
  });
  it('không khôi phục được thì null và không gọi lịch sử; lịch sử lỗi thì null', async () => {
    const get = vi.fn(never);
    expect(await resolvePendingStreak(restore({ available: false }), get)).toBeNull();
    expect(await resolvePendingStreak(restore({ missedDate: null }), get)).toBeNull();
    expect(get).not.toHaveBeenCalled();
    expect(await resolvePendingStreak(restore(), async () => Promise.reject(new Error('x')))).toBeNull();
  });
});
