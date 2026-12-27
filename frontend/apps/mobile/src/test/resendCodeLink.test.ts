import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Hai màn nhập mã khôi phục (44c và "Quên mật khẩu hiện tại?" ở Cài đặt) dùng chung `useOtpViewModel`, nên phải dùng chung link
 * "Gửi lại mã" để khóa và đếm ngược theo `resendButton`. Trước đây màn Cài đặt tự dựng link, chỉ khóa khi đang gửi: sau 429
 * link vẫn sáng, bấm không gửi và không phản hồi tới hết thời gian chờ (review PR #62).
 */
const SRC = join(__dirname, '..');
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : [];
  });
const rel = (f: string) => f.slice(SRC.length + 1).replaceAll('\\', '/');
const source = (path: string) => readFileSync(join(SRC, path), 'utf8');

const OTP_SCREENS = ['features/auth/presentation/ForgotPasswordOtpScreen.tsx', 'features/profile/presentation/RecoverPasswordScreens.tsx'];

describe('link "Gửi lại mã" của các màn nhập mã khôi phục', () => {
  it('mọi màn dùng useOtpViewModel đều nằm trong danh sách và dùng ResendCodeLink theo vm.resendButton', () => {
    const users = files(SRC)
      .filter((f) => readFileSync(f, 'utf8').includes('useOtpViewModel('))
      .map(rel)
      .sort();
    expect(users).toEqual([...OTP_SCREENS].sort());
    for (const screen of OTP_SCREENS) {
      const text = source(screen);
      expect(text, screen).toContain('<ResendCodeLink');
      expect(text, screen).toContain('button={vm.resendButton}');
      expect(text, screen).toContain('secondsLeft={vm.resendSeconds}');
      expect(text, screen).not.toContain("t('auth.otp.resend')");
      expect(text, screen).not.toContain('disabled={vm.resending}');
    }
  });

  it('chỉ ResendCodeLink dựng nhãn "Gửi lại mã" (không màn nào tự dựng lại)', () => {
    const users = files(SRC)
      .filter((f) => /auth\.otp\.resend(In|ing)?'/.test(readFileSync(f, 'utf8')))
      .map(rel);
    expect(users).toEqual([]);
    expect(source('features/auth/presentation/ResendCodeLink.tsx')).toContain('disabled={button.disabled}');
  });

  it('Cài đặt: "Quên mật khẩu hiện tại?" xin mã qua passwordResetCodes; 429 vẫn mở màn nhập mã kèm câu báo (GAP-139)', () => {
    const vm = readFileSync(join(SRC, 'features/profile/presentation/useAccountViewModels.ts'), 'utf8');
    expect(vm).not.toContain('auth.requestPasswordReset');
    expect(vm).toContain('nextAfterResetRequest(await passwordResetCodes.request(email))');
    expect(source('features/profile/presentation/ChangePasswordScreen.tsx')).toContain(
      "(email, notice) => nav.navigate('RecoverPasswordOtp', notice ? { email, notice } : { email })",
    );
    expect(source('features/profile/presentation/RecoverPasswordScreens.tsx')).toMatch(/useOtpViewModel\([\s\S]*?params\.notice,\s*\)/);
  });
});
