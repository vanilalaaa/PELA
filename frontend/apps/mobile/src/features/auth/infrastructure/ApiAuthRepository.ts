import type { PelaClient } from '@pela/api-contract';
import { call, unwrap } from '../../../core/infrastructure/http';
import type { AuthRepository } from '../application';
import { toAuthTokens, toPasswordResetTicket } from './authMappers';

/** Auth qua backend /v1/auth/* (OpenAPI tag identity). */
export function createApiAuthRepository(client: PelaClient): AuthRepository {
  return {
    register: (body) => call(async () => unwrap(await client.POST('/auth/register', { body }))),
    async login(body) {
      return toAuthTokens(unwrap(await call(() => client.POST('/auth/login', { body }))));
    },
    async socialLogin(body) {
      return toAuthTokens(unwrap(await call(() => client.POST('/auth/social-login', { body }))));
    },
    async logout(allDevices) {
      unwrap(await call(() => client.POST('/auth/logout', { body: { allDevices } })));
    },
    getMe: () => call(async () => unwrap(await client.GET('/me'))),
    async requestPasswordReset(email) {
      unwrap(await call(() => client.POST('/auth/password/forgot', { body: { email } })));
    },
    async verifyPasswordOtp(email, code) {
      return toPasswordResetTicket(unwrap(await call(() => client.POST('/auth/password/verify-otp', { body: { email, code } }))));
    },
    async resetPassword(body) {
      unwrap(await call(() => client.POST('/auth/password/reset', { body })));
    },
  };
}
