import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { ProfileRepository } from '../application/ProfileRepository';
import { toProfile } from './profileMappers';

/**
 * Hồ sơ của mình qua `GET /profile/me` + `GET /account`, sửa qua `PATCH /account` (mỗi lần một trường, để trường lỗi không
 * chặn trường kia) và `POST /account/avatar` (multipart). Hạn đổi tên lấy từ `*ChangeableAt`; số ngày chờ và độ dài
 * username dùng mặc định SRS (API-68).
 *
 * `toUploadFile` đổi đường dẫn ảnh trên máy thành tệp gửi multipart. Từ Expo 58, `fetch` mặc định là `expo/fetch`: nó đọc
 * nội dung tệp qua `bytes()` và báo "Unsupported FormDataPart implementation" với phần `{ uri, name, type }` kiểu React
 * Native cũ, nên ảnh phải là `File` của expo-file-system (bản thật nối ở container).
 */
export function createApiProfileRepository(client: PelaClient, toUploadFile: (uri: string) => Blob): ProfileRepository {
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
      await call(async () => {
        const upload = toUploadFile(file.uri);
        return unwrap(
          await client.POST('/account/avatar', {
            body: { file: upload as unknown as string },
            bodySerializer: () => {
              const form = new FormData();
              form.append('file', upload, 'avatar.jpg');
              return form;
            },
          }),
        );
      });
      return load();
    },
  };
}
