import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { ProfileRepository } from '../application/ProfileRepository';
import { toProfile } from './profileMappers';

/**
 * Hồ sơ của mình qua `GET /profile/me` + `GET /account`, sửa qua `PATCH /account` (mỗi lần một trường, để trường lỗi không
 * chặn trường kia) và `POST /account/avatar` (multipart). Hạn đổi tên lấy từ `*ChangeableAt`; số ngày chờ và độ dài
 * username dùng mặc định SRS (API-68).
 */
export function createApiProfileRepository(client: PelaClient): ProfileRepository {
  const load = () =>
    call(async () => {
      const [me, account] = await Promise.all([client.GET('/profile/me').then((r) => unwrap(r)), client.GET('/account').then((r) => unwrap(r))]);
      return toProfile(me, account);
    });

  return {
    getProfile: load,
    updateFullName: async (fullName) => {
      await call(async () => unwrap(await client.PATCH('/account', { body: { fullName } })));
      return load();
    },
    updateUsername: async (username) => {
      await call(async () => unwrap(await client.PATCH('/account', { body: { username } })));
      return load();
    },
    uploadAvatar: async (file) => {
      await call(async () =>
        unwrap(
          await client.POST('/account/avatar', {
            // React Native: phần `file` là { uri, name, type } (không phải Blob).
            body: { file: { uri: file.uri, name: 'avatar.jpg', type: file.mimeType } as unknown as string },
            bodySerializer: (body) => {
              const form = new FormData();
              form.append('file', (body as unknown as { file: never }).file);
              return form;
            },
          }),
        ),
      );
      return load();
    },
  };
}
