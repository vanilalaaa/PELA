import { describe, expect, it } from 'vitest';
import { createFakeServer } from '../../../core/infrastructure/fakeServer';
import { createApiClient } from '../../../core/infrastructure/http/createApiClient';
import { createMemoryTokenStore } from '../../../core/infrastructure/http/tokenStore';
import { createApiProfileRepository } from './ApiProfileRepository';
import { testUploadFile } from './testUploadFile';
import { PROFILE_SCENARIOS, registerProfileHandlers } from './mock/profileHandlers';

const ME = 'de5e0000-0000-4000-8000-000000000001';
const NOW = Date.parse('2026-12-18T03:00:00Z');

async function setup() {
  const server = createFakeServer({ now: () => NOW });
  registerProfileHandlers(server, { learnerLevel: async () => 'A2' });
  const tokenStore = createMemoryTokenStore();
  const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn: server.fetch });
  await tokenStore.set(server.sessions.issue(ME));
  return { server, repo: createApiProfileRepository(client, testUploadFile) };
}

describe('ApiProfileRepository (server giả, UC-04)', () => {
  it('hồ sơ của learner 1 theo seed: tên, bậc, bạn bè, lời mời, huy hiệu nổi bật', async () => {
    const { repo } = await setup();
    const p = await repo.getProfile();
    expect(p).toMatchObject({
      userId: ME,
      fullName: 'Minh Anh Demo',
      username: 'demo_minhanh',
      cefrLevel: 'A2',
      friendCount: 3,
      pendingRequestCount: 1,
      hasPassword: true,
      fullNameNextChangeAt: null,
      usernameNextChangeAt: null,
    });
    expect(p.displayedBadges).toHaveLength(3);
    expect(p.starTotal).toBe(1250);
    expect(p.currentStreak).toBe(12);
  });

  it('đổi tên rồi bị chờ 10 ngày theo BR-32; đổi lần hai trả COOLDOWN_ACTIVE kèm hạn', async () => {
    const { repo } = await setup();
    await repo.updateFullName('Lan Anh');
    const p = await repo.getProfile();
    expect(p.fullName).toBe('Lan Anh');
    expect(Date.parse(p.fullNameNextChangeAt!)).toBe(NOW + 10 * 86_400_000);
    await expect(repo.updateFullName('Mai')).rejects.toMatchObject({ status: 409, code: 'COOLDOWN_ACTIVE', details: { field: 'fullName' } });
  });

  it('username: sai khuôn 422, trùng 409, hợp lệ lưu chữ thường và chờ 30 ngày', async () => {
    const { repo } = await setup();
    await expect(repo.updateUsername('Ab')).rejects.toMatchObject({ status: 422 });
    await expect(repo.updateUsername('demo_bao')).rejects.toMatchObject({ status: 409, code: 'USERNAME_TAKEN' });
    await repo.updateUsername('Minh.Anh_01');
    const p = await repo.getProfile();
    expect(p.username).toBe('minh.anh_01');
    expect(Date.parse(p.usernameNextChangeAt!)).toBe(NOW + 30 * 86_400_000);
  });

  it('giá trị trùng hiện tại không đổi và không tính thời gian chờ', async () => {
    const { repo } = await setup();
    await repo.updateFullName('Minh Anh Demo');
    const p = await repo.getProfile();
    expect(p.fullNameNextChangeAt).toBeNull();
  });

  it('kịch bản profile.cooldownActive: cả hai trường đang chờ', async () => {
    const { repo, server } = await setup();
    server.setScenario(PROFILE_SCENARIOS.cooldownActive, true);
    const p = await repo.getProfile();
    expect(p.fullNameNextChangeAt).not.toBeNull();
    expect(p.usernameNextChangeAt).not.toBeNull();
    await expect(repo.updateUsername('khac.ten')).rejects.toMatchObject({ status: 409, code: 'COOLDOWN_ACTIVE', details: { field: 'username' } });
  });

  it('lệnh ghi không tự đọc lại hồ sơ: ghi xong mà GET /profile/me lỗi thì lệnh ghi vẫn thành công', async () => {
    const server = createFakeServer({ now: () => NOW });
    registerProfileHandlers(server, { learnerLevel: async () => 'A2' });
    const calls: string[] = [];
    const fetchFn: typeof fetch = async (input, init) => {
      const req = new Request(input, init);
      calls.push(`${req.method} ${new URL(req.url).pathname.replace(/^.*\/v1/, '')}`);
      if (req.method === 'GET') throw new TypeError('Network request failed');
      return server.fetch(req);
    };
    const tokenStore = createMemoryTokenStore();
    const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn });
    await tokenStore.set(server.sessions.issue(ME));
    const repo = createApiProfileRepository(client, testUploadFile);

    await expect(repo.updateFullName('Lan Anh')).resolves.toBeUndefined();
    await expect(repo.uploadAvatar({ uri: 'file:///cache/avatar-1.jpg', mimeType: 'image/jpeg', size: 1234 })).resolves.toBeUndefined();
    expect(calls.filter((c) => c.startsWith('GET'))).toEqual([]);
  });

  it('tải ảnh: phần file là tệp có nội dung và kiểu image/jpeg, không phải { uri } kiểu React Native', async () => {
    const server = createFakeServer({ now: () => NOW });
    registerProfileHandlers(server, { learnerLevel: async () => 'A2' });
    let sent: unknown = null;
    const fetchFn: typeof fetch = async (input, init) => {
      const req = new Request(input, init);
      if (req.method === 'POST' && req.url.endsWith('/account/avatar')) sent = ((await req.clone().formData()) as unknown as { get(name: string): unknown }).get('file');
      return server.fetch(req);
    };
    const tokenStore = createMemoryTokenStore();
    const { client } = createApiClient({ baseUrl: server.baseUrl, tokenStore, onSessionExpired: () => undefined, fetchFn });
    await tokenStore.set(server.sessions.issue(ME));
    const repo = createApiProfileRepository(client, testUploadFile);

    await repo.uploadAvatar({ uri: 'file:///cache/avatar-1.jpg', mimeType: 'image/jpeg', size: 1234 });
    const p = await repo.getProfile();

    expect(sent).toBeInstanceOf(Blob);
    const file = sent as unknown as File;
    expect([file.name, file.type, await file.text()]).toEqual(['avatar.jpg', 'image/jpeg', 'file:///cache/avatar-1.jpg']);
    expect(p.avatarUrl).toBeTruthy();
  });
});
