package com.pela.identity.application.port.in;

/** UC-01: đăng nhập bằng tài khoản Google qua Supabase Auth (ID token do app lấy từ Google Sign-In). */
public interface SocialLoginUseCase {

    AuthTokens socialLogin(SocialProvider provider, String idToken, String nonce);

    enum SocialProvider {
        GOOGLE("google");

        private final String supabaseName;

        SocialProvider(String supabaseName) {
            this.supabaseName = supabaseName;
        }

        public String supabaseName() {
            return supabaseName;
        }
    }
}
