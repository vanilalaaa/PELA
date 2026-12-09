import { CLIENT_ERROR_CODES } from '../http/ApiRequestError';
import { EMPTY_SCENARIO, type FakeServer } from './createFakeServer';

export type DevMockMode = 'normal' | 'error' | 'empty';

/**
 * Chế độ dev (DevUiKit) áp cho server giả như cho mock kiểu cũ: 'error' tiêm lỗi 503 MOCK_FORCED_ERROR cho mọi route,
 * 'empty' bật kịch bản danh sách rỗng. Trả hàm gỡ đăng ký.
 */
export function followDevMockMode(server: FakeServer, read: () => DevMockMode, subscribe: (listener: () => void) => () => void): () => void {
  let removeFault: (() => void) | null = null;
  const apply = () => {
    const mode = read();
    removeFault?.();
    removeFault = mode === 'error' ? server.inject({ status: 503, code: CLIENT_ERROR_CODES.mockForced, message: 'Mock forced error (dev setting)' }) : null;
    server.setScenario(EMPTY_SCENARIO, mode === 'empty');
  };
  apply();
  return subscribe(apply);
}
