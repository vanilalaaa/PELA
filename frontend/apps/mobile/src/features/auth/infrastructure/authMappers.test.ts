import { describe, expect, it } from 'vitest';
import { toAuthTokens, toPasswordResetTicket } from './authMappers';

describe('authMappers', () => {
  it('TokenResponse → AuthTokens, bỏ expiresIn và tokenType', () => {
    expect(toAuthTokens({ accessToken: 'a', refreshToken: 'r', expiresIn: 3600, tokenType: 'bearer' })).toEqual({
      accessToken: 'a',
      refreshToken: 'r',
    });
  });

  it('verify-otp: expiresIn (giây) → expiresInSec', () => {
    expect(toPasswordResetTicket({ resetToken: 't', expiresIn: 600 })).toEqual({ resetToken: 't', expiresInSec: 600 });
  });
});
