import { describe, expect, it, vi } from 'vitest';
import type { ImageProcessorPort } from '../../../core/application/image';
import type { ProfileRepository } from './ProfileRepository';
import {
  AVATAR_JPEG_QUALITY,
  AVATAR_MAX_BYTES,
  AVATAR_MAX_SIDE,
  changedFields,
  cooldownDaysFor,
  cooldownUntil,
  fieldLockedUntil,
  mapFieldError,
  mergeSavedFields,
  parseProfile,
  prepareAvatar,
  profileWithSavedFields,
  saveEdits,
  saveProfile,
} from './profileUseCases';
import type { Profile } from './types';

const NOW = Date.parse('2026-12-01T00:00:00Z');
const profile: Profile = {
  userId: 'u1',
  fullName: 'Trần Thuỳ Linh',
  username: 'linh.tran',
  avatarUrl: null,
  cefrLevel: 'B1',
  starTotal: 1250,
  currentStreak: 5,
  wordsLearned: 640,
  friendCount: 6,
  pendingRequestCount: 2,
  displayedBadges: [],
  fullNameNextChangeAt: null,
  usernameNextChangeAt: '2026-12-13T00:00:00Z',
  fullNameCooldownDays: 10,
  usernameCooldownDays: 30,
  usernameMaxLength: 30,
  hasPassword: true,
};
const err = (status: number, code: string, details?: unknown) => Object.assign(new Error(code), { status, code, details });

describe('hạn đổi (BR-32, UC-04 E2)', () => {
  it('còn hạn → trả thời điểm; đã qua hoặc null → null', () => {
    expect(cooldownUntil('2026-12-13T00:00:00Z', NOW)).toBe('2026-12-13T00:00:00Z');
    expect(cooldownUntil('2026-11-30T00:00:00Z', NOW)).toBeNull();
    expect(cooldownUntil(null, NOW)).toBeNull();
  });

  it('username đang khoá; username trống thì đặt lần đầu không khoá', () => {
    expect(fieldLockedUntil(profile, 'username', NOW)).toBe('2026-12-13T00:00:00Z');
    expect(fieldLockedUntil({ ...profile, username: null }, 'username', NOW)).toBeNull();
    expect(fieldLockedUntil(profile, 'fullName', NOW)).toBeNull();
  });
});

describe('chỉ gửi trường đã đổi', () => {
  it('bỏ khoảng trắng hai đầu; không đổi thì rỗng', () => {
    expect(changedFields(profile, { fullName: ' Trần Thuỳ Linh ', username: 'linh.tran' })).toEqual({});
    expect(changedFields(profile, { fullName: 'Linh', username: 'linh.tran' })).toEqual({ fullName: 'Linh' });
    expect(changedFields({ ...profile, username: null }, { fullName: profile.fullName, username: 'linh' })).toEqual({ username: 'linh' });
  });

  it('báo số ngày chờ theo trường đổi (số từ server)', () => {
    expect(cooldownDaysFor(profile, { fullName: 'A', username: 'b' })).toEqual([
      { field: 'fullName', days: 10 },
      { field: 'username', days: 30 },
    ]);
  });
});

describe('lưu từng trường', () => {
  // Server giả trong bộ nhớ: lệnh ghi đổi `server`, `getProfile` đọc lại.
  const repo = (over: Partial<ProfileRepository> = {}) => {
    let server: Profile = { ...profile };
    const r = {
      getProfile: vi.fn(async () => server),
      updateFullName: vi.fn(async (fullName: string) => {
        server = { ...server, fullName };
      }),
      updateUsername: vi.fn(async (username: string) => {
        server = { ...server, username };
      }),
      uploadAvatar: vi.fn(async () => {
        server = { ...server, avatarUrl: 'https://signed/a.jpg' };
      }),
      ...over,
    };
    return r;
  };

  it('username trùng thì báo dưới username, tên vẫn lưu', async () => {
    const r = repo({ updateUsername: vi.fn(async () => Promise.reject(err(409, 'USERNAME_TAKEN'))) });
    const out = await saveEdits(r, { fullName: 'Linh', username: 'admin' }, null);
    expect(out.saved).toEqual(['fullName']);
    expect(out.profile?.fullName).toBe('Linh');
    expect(out.errors).toEqual({ username: { kind: 'taken' } });
  });

  it('không gọi endpoint của trường không đổi', async () => {
    const r = repo();
    await saveProfile(r, { username: 'linh' });
    expect(r.updateFullName).not.toHaveBeenCalled();
    expect(r.updateUsername).toHaveBeenCalledWith('linh');
  });

  describe('lưu cả ảnh chờ lưu (GAP-144)', () => {
    const file = { uri: 'file:///out.jpg', mimeType: 'image/jpeg' as const, size: 1000 };

    it('chỉ đổi ảnh: tải ảnh lên, không gọi endpoint trường nào, trả hồ sơ server', async () => {
      const r = repo();
      const out = await saveEdits(r, {}, file);
      expect(r.uploadAvatar).toHaveBeenCalledWith(file);
      expect(r.updateFullName).not.toHaveBeenCalled();
      expect(out).toMatchObject({ avatar: { ok: true }, saved: [], errors: {} });
      expect(out.profile?.avatarUrl).toBe('https://signed/a.jpg');
    });

    it('ảnh và tên: ảnh tải trước, tên lưu sau, đọc lại hồ sơ đúng một lần sau cùng', async () => {
      const order: string[] = [];
      const base = repo();
      const r = repo({
        uploadAvatar: vi.fn(async (f) => (order.push('avatar'), base.uploadAvatar(f))),
        updateFullName: vi.fn(async (n: string) => (order.push('name'), base.updateFullName(n))),
        getProfile: vi.fn(async () => (order.push('load'), base.getProfile())),
      });
      const out = await saveEdits(r, { fullName: 'Linh' }, file);
      expect(order).toEqual(['avatar', 'name', 'load']);
      expect(out).toMatchObject({ avatar: { ok: true }, saved: ['fullName'], profile: { fullName: 'Linh', avatarUrl: 'https://signed/a.jpg' } });
    });

    it('ảnh lỗi không chặn tên; lỗi tạm thời báo được gửi lại, ảnh quá lớn thì không', async () => {
      const r = repo({ uploadAvatar: vi.fn(async () => Promise.reject(err(503, 'STORAGE_UNAVAILABLE'))) });
      const out = await saveEdits(r, { fullName: 'Linh' }, file);
      expect(out).toMatchObject({ avatar: { ok: false, error: 'storage', retryable: true }, saved: ['fullName'], profile: { fullName: 'Linh' } });

      const big = repo({ uploadAvatar: vi.fn(async () => Promise.reject(err(413, 'AVATAR_TOO_LARGE'))) });
      const out2 = await saveEdits(big, {}, file);
      expect(out2).toMatchObject({ avatar: { ok: false, error: 'tooLarge', retryable: false }, saved: [], profile: null });
      // Không lưu được gì thì không đọc lại hồ sơ.
      expect(big.getProfile).not.toHaveBeenCalled();
    });

    it('ghi xong mà đọc lại hồ sơ lỗi (mất mạng): ảnh, tên, username vẫn là đã lưu, không báo lỗi, profile null', async () => {
      const r = repo({ getProfile: vi.fn(async () => Promise.reject(err(0, 'NETWORK_ERROR'))) });
      const out = await saveEdits(r, { fullName: 'Linh', username: 'linh' }, file);
      expect(out).toEqual({ avatar: { ok: true }, saved: ['fullName', 'username'], errors: {}, profile: null });
      // Mỗi lệnh ghi chỉ gửi một lần: bấm Lưu lại không cần thiết.
      expect(r.uploadAvatar).toHaveBeenCalledTimes(1);
      expect(r.updateFullName).toHaveBeenCalledTimes(1);
      expect(r.updateUsername).toHaveBeenCalledTimes(1);
    });

    it('không có ảnh chờ lưu thì không gọi tải ảnh, avatar null', async () => {
      const r = repo();
      const out = await saveEdits(r, { username: 'linh' }, null);
      expect(r.uploadAvatar).not.toHaveBeenCalled();
      expect(out.avatar).toBeNull();
    });
  });

  it('ánh xạ lỗi: 409 COOLDOWN_ACTIVE kèm ngày, 422, mất mạng', () => {
    expect(mapFieldError(err(409, 'COOLDOWN_ACTIVE', { nextChangeAt: '2026-12-13T00:00:00Z' }))).toEqual({
      kind: 'cooldown',
      nextChangeAt: '2026-12-13T00:00:00Z',
    });
    expect(mapFieldError(err(422, 'VALIDATION_FAILED'))).toEqual({ kind: 'invalid' });
    expect(mapFieldError(err(0, 'NETWORK_ERROR'))).toEqual({ kind: 'network' });
  });
});

describe('ảnh đại diện: định dạng → nén 512px JPEG 0.8 → ≤ 5 MB sau nén', () => {
  const processor = (size: number): ImageProcessorPort & { toJpeg: ReturnType<typeof vi.fn> } => ({
    toJpeg: vi.fn(async () => ({ uri: 'file:///out.jpg', size })),
  });

  it('sai định dạng thì từ chối, không nén', async () => {
    const p = processor(100);
    expect(await prepareAvatar({ uri: 'file:///a.gif', mimeType: 'image/gif' }, p)).toEqual({ ok: false, reason: 'format' });
    expect(p.toJpeg).not.toHaveBeenCalled();
  });

  it('ảnh gốc lớn vẫn nhận nếu sau nén ≤ 5 MB; nén đúng tham số', async () => {
    const p = processor(300_000);
    const r = await prepareAvatar({ uri: 'file:///big.heic', mimeType: 'image/heic' }, p);
    expect(p.toJpeg).toHaveBeenCalledWith('file:///big.heic', AVATAR_MAX_SIDE, AVATAR_JPEG_QUALITY);
    expect(r).toEqual({ ok: true, file: { uri: 'file:///out.jpg', mimeType: 'image/jpeg', size: 300_000 } });
  });

  it('sau nén vẫn > 5 MB thì từ chối', async () => {
    expect(await prepareAvatar({ uri: 'file:///a.png', mimeType: 'image/png' }, processor(AVATAR_MAX_BYTES + 1))).toEqual({
      ok: false,
      reason: 'tooLarge',
    });
  });

  it('không có MIME thì xét đuôi file', async () => {
    expect((await prepareAvatar({ uri: 'file:///a.JPG', mimeType: null }, processor(10))).ok).toBe(true);
    expect((await prepareAvatar({ uri: 'file:///a.webp', mimeType: null }, processor(10))).ok).toBe(false);
  });
});

it('ảnh chụp hồ sơ: khuôn cũ → null', () => {
  expect(parseProfile(profile)).toEqual(profile);
  expect(parseProfile({ userId: 'u1', fullName: 'A' })).toBeNull();
});

describe('profileWithSavedFields (đọc lại hồ sơ sau khi lưu bị lỗi)', () => {
  const saved = { profile, values: { fullName: 'Linh Trần' }, savedAt: NOW };

  it('màn vẫn giữ hồ sơ lúc bấm Lưu: lấy tên vừa lưu, ô nhập không còn là thay đổi, tên bị khoá theo số ngày chờ', () => {
    const eff = profileWithSavedFields(profile, saved)!;
    expect(eff.fullName).toBe('Linh Trần');
    expect(changedFields(eff, { fullName: 'Linh Trần', username: 'linh.tran' })).toEqual({});
    expect(fieldLockedUntil(eff, 'fullName', NOW)).toBe('2026-12-11T00:00:00.000Z');
    expect(eff.username).toBe('linh.tran');
    expect(eff.usernameNextChangeAt).toBe(profile.usernameNextChangeAt);
  });

  it('hồ sơ mới đã về (khác tham chiếu): dùng hồ sơ mới, bỏ giá trị tạm', () => {
    const fresh = { ...profile, fullName: 'Tên trên server' };
    expect(profileWithSavedFields(fresh, saved)).toBe(fresh);
    expect(profileWithSavedFields(profile, null)).toBe(profile);
    expect(profileWithSavedFields(null, saved)).toBeNull();
  });

  it('đặt ID lần đầu: ID vừa lưu bị khoá; ID trống giữ null', () => {
    const noId = { ...profile, username: null, usernameNextChangeAt: null };
    const eff = profileWithSavedFields(noId, { profile: noId, values: { username: 'linh' }, savedAt: NOW })!;
    expect(eff.username).toBe('linh');
    expect(fieldLockedUntil(eff, 'username', NOW)).toBe('2026-12-31T00:00:00.000Z');
    expect(profileWithSavedFields(noId, { profile: noId, values: { username: '' }, savedAt: NOW })!.username).toBeNull();
  });

  it('số ngày chờ 0: không khoá', () => {
    const p0 = { ...profile, fullNameCooldownDays: 0 };
    const eff = profileWithSavedFields(p0, { profile: p0, values: { fullName: 'X' }, savedAt: NOW })!;
    expect(fieldLockedUntil(eff, 'fullName', NOW)).toBeNull();
  });

  it('mergeSavedFields: lưu tên rồi lưu ID trên cùng hồ sơ thì gộp; hồ sơ khác thì thay', () => {
    const second = { profile, values: { username: 'linh.moi' }, savedAt: NOW + 1000 };
    expect(mergeSavedFields(saved, second)).toEqual({ profile, values: { fullName: 'Linh Trần', username: 'linh.moi' }, savedAt: NOW + 1000 });
    const other = { ...second, profile: { ...profile } };
    expect(mergeSavedFields(saved, other)).toBe(other);
    expect(mergeSavedFields(null, second)).toBe(second);
  });
});
