package com.pela.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pela.identity.application.port.out.SupabaseAuthException;
import com.pela.identity.application.port.out.SupabaseAuthPort;
import com.pela.identity.application.port.out.SupabaseAuthPort.LogoutScope;
import com.pela.identity.application.port.out.SupabaseSession;
import static org.mockito.Mockito.never;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.mockito.Mockito.doThrow;
import com.pela.identity.application.port.in.PurgeDeletedAccountsUseCase;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.support.PostgresIntegrationTest;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockMultipartFile;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import com.pela.shared.application.port.out.EmailPort;
import java.util.List;
import java.util.Map;
import com.pela.support.Concurrently;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import org.mockito.ArgumentCaptor;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** UC-04 với bảng users thật; Supabase Auth và Storage được mock. */
@AutoConfigureMockMvc
class AccountIT extends PostgresIntegrationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @MockitoBean
    SupabaseAuthPort supabase;

    @MockitoBean
    StoragePort storage;

    @MockitoBean
    EmailPort email;

    @Autowired
    PurgeDeletedAccountsUseCase purge;

    UUID userId;

    @BeforeEach
    void setUp() {
        userId = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES (?, ?, '{\"full_name\":\"Account IT\"}')",
                userId, email());
        jdbc.update("UPDATE users SET status = 'active' WHERE user_id = ?", userId);
        when(storage.signedUrl(eq(StoragePort.AVATARS_BUCKET), anyString(), any()))
                .thenAnswer(inv -> "https://signed.example.test/" + inv.getArgument(1));
    }

    void withPassword() {
        jdbc.update("INSERT INTO auth.identities (user_id, provider) VALUES (?, 'email')", userId);
    }

    String email() {
        return "acc-" + userId + "@example.test";
    }

    MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder request) {
        return request.with(jwt().jwt(j -> j.subject(userId.toString())));
    }

    @Test
    void viewAndRenameWithCooldowns() throws Exception {
        mvc.perform(as(get("/v1/account")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email()))
                .andExpect(jsonPath("$.fullName").value("Account IT"))
                .andExpect(jsonPath("$.fullNameChangeableAt").doesNotExist());

        String uname = "u" + userId.toString().substring(0, 8);
        mvc.perform(as(patch("/v1/account")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\" New Name \",\"username\":\"" + uname.toUpperCase() + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("New Name"))
                .andExpect(jsonPath("$.username").value(uname))
                .andExpect(jsonPath("$.fullNameChangeableAt").isString())
                .andExpect(jsonPath("$.usernameChangeableAt").isString());

        // BR-32: đổi lại ngay bị chặn, giữ nguyên giá trị cũ
        mvc.perform(as(patch("/v1/account")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Again\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("COOLDOWN_ACTIVE"))
                .andExpect(jsonPath("$.error.details.field").value("fullName"));
        // Gửi lại đúng giá trị hiện tại không tính là đổi
        mvc.perform(as(patch("/v1/account")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"New Name\"}"))
                .andExpect(status().isOk());

        // Hết thời gian chờ tên (10 ngày) nhưng username (30 ngày) vẫn chờ
        jdbc.update("UPDATE users SET full_name_changed_at = now() - interval '10 days 1 second', "
                + "username_changed_at = now() - interval '29 days' WHERE user_id = ?", userId);
        mvc.perform(as(patch("/v1/account")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\":\"Third\",\"username\":\"other_name\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.details.field").value("username"));
        assertThat(jdbc.queryForObject("SELECT full_name FROM users WHERE user_id = ?", String.class, userId))
                .isEqualTo("New Name");
    }

    @Test
    void profileRulesComeFromSettings() throws Exception {
        mvc.perform(as(get("/v1/account/profile-rules")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nameCooldownDays").value(10))
                .andExpect(jsonPath("$.usernameCooldownDays").value(30))
                .andExpect(jsonPath("$.username.pattern").value("^[a-z0-9._]+$"))
                .andExpect(jsonPath("$.username.minLength").value(3))
                .andExpect(jsonPath("$.username.maxLength").value(30))
                .andExpect(jsonPath("$.avatar.maxBytes").value(5242880))
                .andExpect(jsonPath("$.avatar.contentTypes[1]").value("image/png"))
                .andExpect(jsonPath("$.deletionGraceDays").value(30));
        jdbc.update("UPDATE users SET role = 'admin' WHERE user_id = ?", userId);
        mvc.perform(as(get("/v1/account/profile-rules"))).andExpect(jsonPath("$.nameCooldownDays").value(0));
    }

    @Test
    void usernameMustBeValidAndUnique() throws Exception {
        UUID other = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", other, "other-" + other + "@example.test");
        String taken = "t" + other.toString().substring(0, 8);
        jdbc.update("UPDATE users SET username = ? WHERE user_id = ?", taken, other);

        mvc.perform(as(patch("/v1/account")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + taken.toUpperCase() + "\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("USERNAME_TAKEN"));
        mvc.perform(as(patch("/v1/account")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"bad name!\"}"))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void avatarUploadResizesStoresAndReplacesOldFile() throws Exception {
        jdbc.update("UPDATE users SET avatar_url = ? WHERE user_id = ?", userId + "/old.png", userId);
        BufferedImage img = new BufferedImage(1000, 1000, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream png = new ByteArrayOutputStream();
        ImageIO.write(img, "png", png);

        mvc.perform(as(multipart("/v1/account/avatar")
                        .file(new MockMultipartFile("file", "me.png", "image/png", png.toByteArray()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").value(org.hamcrest.Matchers.startsWith(
                        "https://signed.example.test/" + userId + "/")));

        ArgumentCaptor<String> path = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<byte[]> bytes = ArgumentCaptor.forClass(byte[].class);
        verify(storage).upload(eq(StoragePort.AVATARS_BUCKET), path.capture(), bytes.capture(), eq("image/png"));
        assertThat(path.getValue()).startsWith(userId + "/").endsWith(".png");
        assertThat(ImageIO.read(new java.io.ByteArrayInputStream(bytes.getValue())).getWidth()).isEqualTo(512);
        assertThat(jdbc.queryForObject("SELECT avatar_url FROM users WHERE user_id = ?", String.class, userId))
                .isEqualTo(path.getValue());
        verify(storage).delete(StoragePort.AVATARS_BUCKET, userId + "/old.png");
    }

    /** API-84: tài khoản chưa có ảnh. */
    @Test
    void firstAvatarUploadWorksWithoutAnOldFile() throws Exception {
        assertThat(jdbc.queryForObject("SELECT avatar_url FROM users WHERE user_id = ?", String.class, userId)).isNull();
        ByteArrayOutputStream png = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(64, 64, BufferedImage.TYPE_INT_RGB), "png", png);

        mvc.perform(as(multipart("/v1/account/avatar")
                        .file(new MockMultipartFile("file", "me.png", "image/png", png.toByteArray()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").isString());

        assertThat(jdbc.queryForObject("SELECT avatar_url FROM users WHERE user_id = ?", String.class, userId))
                .startsWith(userId + "/");
        verify(storage, org.mockito.Mockito.never()).delete(any(), any());
    }

    @Test
    void avatarRejectsWrongTypeAndOversize() throws Exception {
        mvc.perform(as(multipart("/v1/account/avatar")
                        .file(new MockMultipartFile("file", "x.gif", "image/png", "GIF89a....".getBytes()))))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("AVATAR_UNSUPPORTED_TYPE"));

        byte[] big = new byte[5 * 1024 * 1024 + 1];
        big[0] = (byte) 0xFF;
        big[1] = (byte) 0xD8;
        big[2] = (byte) 0xFF;
        mvc.perform(as(multipart("/v1/account/avatar")
                        .file(new MockMultipartFile("file", "x.jpg", "image/jpeg", big))))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("AVATAR_TOO_LARGE"));
    }

    SupabaseSession reauthSession() {
        return new SupabaseSession("reauth-" + userId, "r", 3600, "bearer", userId, true);
    }

    String reauth(String purpose) throws Exception {
        when(supabase.signInWithPassword(email(), "Secret123")).thenReturn(reauthSession());
        String body = mvc.perform(as(post("/v1/me/reauth")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"" + purpose + "\",\"password\":\"Secret123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.expiresAt").isString())
                .andReturn().getResponse().getContentAsString();
        return com.jayway.jsonpath.JsonPath.read(body, "$.reauthToken");
    }

    @Test
    void changeEmailNeedsReauthTokenAndSyncsAfterConfirmation() throws Exception {
        withPassword();
        String newEmail = "new-" + userId + "@example.test";
        String body = "{\"newEmail\":\"" + newEmail.toUpperCase() + "\",\"reauthToken\":\"%s\"}";

        mvc.perform(as(post("/v1/account/change-email")).contentType(MediaType.APPLICATION_JSON)
                        .content(body.formatted("forged")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("REAUTH_REQUIRED"));

        String token = reauth("change_email");
        mvc.perform(as(post("/v1/account/change-email")).contentType(MediaType.APPLICATION_JSON)
                        .content(body.formatted(token)))
                .andExpect(status().isAccepted());
        verify(supabase).updateEmail("token", newEmail);
        verify(supabase).logout("reauth-" + userId, LogoutScope.LOCAL);
        // Chưa xác minh: email cũ vẫn giữ
        assertThat(jdbc.queryForObject("SELECT email FROM users WHERE user_id = ?", String.class, userId))
                .isEqualTo(email());

        // Token chỉ dùng một lần
        mvc.perform(as(post("/v1/account/change-email")).contentType(MediaType.APPLICATION_JSON)
                        .content(body.formatted(token)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("REAUTH_REQUIRED"));

        // Supabase đổi auth.users.email khi người dùng bấm liên kết; trigger V15 đồng bộ users.email
        jdbc.update("UPDATE auth.users SET email = ? WHERE id = ?", newEmail, userId);
        assertThat(jdbc.queryForObject("SELECT email FROM users WHERE user_id = ?", String.class, userId))
                .isEqualTo(newEmail);
    }

    @Test
    void wrongPasswordOnReauthIs422AndCountsTowardLockout() throws Exception {
        withPassword();
        when(supabase.signInWithPassword(email(), "wrong"))
                .thenThrow(new SupabaseAuthException(SupabaseAuthException.Reason.INVALID_CREDENTIALS, "x"));

        mvc.perform(as(post("/v1/me/reauth")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"change_password\",\"password\":\"wrong\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("INVALID_CURRENT_PASSWORD"));
        assertThat(jdbc.queryForObject("SELECT failed_login_count FROM users WHERE user_id = ?", Integer.class, userId))
                .isEqualTo(1);
        verify(supabase, never()).updatePassword(anyString(), anyString());
    }

    @Test
    void changePasswordWithTokenBoundToPurpose() throws Exception {
        withPassword();
        String body = "{\"reauthToken\":\"%s\",\"newPassword\":\"%s\",\"confirmPassword\":\"%s\"}";

        // Token xin cho mục đích khác không dùng được
        String deleteToken = reauth("delete_account");
        mvc.perform(as(post("/v1/account/change-password")).contentType(MediaType.APPLICATION_JSON)
                        .content(body.formatted(deleteToken, "NewSecret1", "NewSecret1")))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("REAUTH_REQUIRED"));

        String token = reauth("change_password");
        // Mật khẩu yếu bị từ chối trước khi tiêu thụ token
        mvc.perform(as(post("/v1/account/change-password")).contentType(MediaType.APPLICATION_JSON)
                        .content(body.formatted(token, "weak", "weak")))
                .andExpect(status().isUnprocessableEntity());
        mvc.perform(as(post("/v1/account/change-password")).contentType(MediaType.APPLICATION_JSON)
                        .content(body.formatted(token, "NewSecret1", "NewSecret1")))
                .andExpect(status().isNoContent());
        verify(supabase).updatePassword("token", "NewSecret1");
    }

    @Test
    void deleteAccountLogsOutEverywhereAndBlocksFurtherRequests() throws Exception {
        withPassword();
        String token = reauth("delete_account");

        mvc.perform(as(delete("/v1/account")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reauthToken\":\"" + token + "\"}"))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.deletionScheduledAt").isString());

        verify(supabase).logout("token", LogoutScope.GLOBAL);
        assertThat(jdbc.queryForMap("SELECT status, deletion_requested_at FROM users WHERE user_id = ?", userId))
                .containsEntry("status", "pending_deletion")
                .extractingByKey("deletion_requested_at").isNotNull();

        // Token cũ còn hạn cũng bị chặn (AccountStatusFilter)
        mvc.perform(as(get("/v1/account")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("ACCOUNT_PENDING_DELETION"));
    }

    @Test
    void deleteAccountWithoutReauthTokenIs401() throws Exception {
        mvc.perform(as(delete("/v1/account")).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("REAUTH_REQUIRED"));
        assertThat(jdbc.queryForObject("SELECT status FROM users WHERE user_id = ?", String.class, userId))
                .isEqualTo("active");
    }

    @Test
    void googleOnlyAccountDeletesWithEmailOtp() throws Exception {
        mvc.perform(as(get("/v1/account")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasPassword").value(false));

        // Không có mật khẩu: không đổi email / mật khẩu, không xác thực lại bằng mật khẩu
        mvc.perform(as(post("/v1/me/reauth/otp")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"change_password\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("PASSWORD_NOT_SET"));
        mvc.perform(as(post("/v1/me/reauth")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"delete_account\",\"password\":\"Secret123\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("PASSWORD_NOT_SET"));
        mvc.perform(as(post("/v1/account/change-email")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newEmail\":\"x-" + userId + "@example.test\",\"reauthToken\":\"t\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("PASSWORD_NOT_SET"));

        mvc.perform(as(post("/v1/me/reauth/otp")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"delete_account\"}"))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.expiresAt").isString());
        ArgumentCaptor<Map<String, String>> vars = ArgumentCaptor.captor();
        verify(email).send(eq(email()), eq("reauth-otp"), vars.capture());
        String code = vars.getValue().get("otp");
        assertThat(code).matches("[0-9]{6}");
        assertThat(jdbc.queryForObject("SELECT code_hash FROM reauth_otp WHERE user_id = ?", String.class, userId))
                .doesNotContain(code);

        // Gửi lại quá sớm
        mvc.perform(as(post("/v1/me/reauth/otp")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"delete_account\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(jsonPath("$.error.code").value("OTP_RESEND_TOO_SOON"));

        String wrong = code.equals("000000") ? "111111" : "000000";
        mvc.perform(as(post("/v1/me/reauth")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"delete_account\",\"otp\":\"" + wrong + "\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("INVALID_OTP"))
                .andExpect(jsonPath("$.error.details.attemptsLeft").value(4));

        String body = mvc.perform(as(post("/v1/me/reauth")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"delete_account\",\"otp\":\"" + code + "\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String token = com.jayway.jsonpath.JsonPath.read(body, "$.reauthToken");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM reauth_token WHERE token_hash = ?", Integer.class, token))
                .isZero();

        mvc.perform(as(delete("/v1/account")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reauthToken\":\"" + token + "\"}"))
                .andExpect(status().isAccepted());
    }

    @Test
    void otpIsCancelledAfterMaxWrongAttempts() throws Exception {
        mvc.perform(as(post("/v1/me/reauth/otp")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"delete_account\"}"))
                .andExpect(status().isAccepted());
        ArgumentCaptor<Map<String, String>> vars = ArgumentCaptor.captor();
        verify(email).send(anyString(), anyString(), vars.capture());
        String code = vars.getValue().get("otp");
        String wrong = code.equals("000000") ? "111111" : "000000";
        for (int i = 0; i < 5; i++) {
            mvc.perform(as(post("/v1/me/reauth")).contentType(MediaType.APPLICATION_JSON)
                            .content("{\"purpose\":\"delete_account\",\"otp\":\"" + wrong + "\"}"))
                    .andExpect(jsonPath("$.error.code").value("INVALID_OTP"));
        }
        // Mã đúng cũng không còn dùng được
        mvc.perform(as(post("/v1/me/reauth")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"delete_account\",\"otp\":\"" + code + "\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.code").value("OTP_EXPIRED"));
        // Hết lượt không bỏ qua được khoảng chờ gửi lại
        mvc.perform(as(post("/v1/me/reauth/otp")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"delete_account\"}"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.error.code").value("OTP_RESEND_TOO_SOON"));
    }

    @Test
    void parallelGuessesCannotExceedMaxAttempts() throws Exception {
        mvc.perform(as(post("/v1/me/reauth/otp")).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"delete_account\"}"))
                .andExpect(status().isAccepted());
        ArgumentCaptor<Map<String, String>> vars = ArgumentCaptor.captor();
        verify(email).send(anyString(), anyString(), vars.capture());
        String wrong = vars.getValue().get("otp").equals("000000") ? "111111" : "000000";

        List<String> bodies = Concurrently.run(12, i -> () -> mvc.perform(as(post("/v1/me/reauth"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"purpose\":\"delete_account\",\"otp\":\"" + wrong + "\"}"))
                .andReturn().getResponse().getContentAsString());

        assertThat(bodies.stream().filter(b -> b.contains("INVALID_OTP"))).hasSize(5);
        assertThat(bodies.stream().filter(b -> b.contains("OTP_EXPIRED"))).hasSize(7);
    }

    @Test
    void purgeDeletesOnlyAccountsPastGracePeriod() throws Exception {
        UUID recent = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", recent, "recent-" + recent + "@example.test");
        jdbc.update("UPDATE users SET status = 'pending_deletion', deletion_requested_at = now() - interval '29 days' "
                + "WHERE user_id = ?", recent);
        jdbc.update("UPDATE users SET status = 'pending_deletion', deletion_requested_at = now() - interval '31 days', "
                + "avatar_url = ? WHERE user_id = ?", userId + "/a.jpg", userId);
        // Mock Supabase: xoá auth.users như Admin API thật (cascade sang users)
        org.mockito.Mockito.doAnswer(inv -> jdbc.update("DELETE FROM auth.users WHERE id = ?", (Object) inv.getArgument(0)))
                .when(supabase).deleteUser(any());

        assertThat(purge.purgeDue()).isGreaterThanOrEqualTo(1);

        verify(supabase).deleteUser(userId);
        verify(supabase, never()).deleteUser(recent);
        verify(storage).delete(StoragePort.AVATARS_BUCKET, userId + "/a.jpg");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users WHERE user_id = ?", Integer.class, userId)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users WHERE user_id = ?", Integer.class, recent)).isOne();
    }

    @Test
    void purgeKeepsAccountWhenSupabaseIsUnavailable() {
        jdbc.update("UPDATE users SET status = 'pending_deletion', deletion_requested_at = now() - interval '31 days' "
                + "WHERE user_id = ?", userId);
        doThrow(new SupabaseAuthException(SupabaseAuthException.Reason.UNAVAILABLE, "down"))
                .when(supabase).deleteUser(any());

        purge.purgeDue();

        assertThat(jdbc.queryForObject("SELECT count(*) FROM users WHERE user_id = ?", Integer.class, userId)).isOne();
    }

    @Test
    void storedAvatarPathIsReturnedAsSignedUrl() throws Exception {
        jdbc.update("UPDATE users SET avatar_url = ? WHERE user_id = ?", userId + "/a.jpg", userId);
        mvc.perform(as(get("/v1/account")))
                .andExpect(jsonPath("$.avatarUrl").value("https://signed.example.test/" + userId + "/a.jpg"));
    }

    /** API-95: không được trả đường dẫn tệp chưa ký. */
    @Test
    void meReturnsASignedAvatarUrl() throws Exception {
        String signed = "https://signed.example.test/" + userId + "/a.jpg";
        mvc.perform(as(get("/v1/me"))).andExpect(status().isOk()).andExpect(jsonPath("$.avatarUrl").isEmpty());

        jdbc.update("UPDATE users SET avatar_url = ? WHERE user_id = ?", userId + "/a.jpg", userId);
        mvc.perform(as(get("/v1/me"))).andExpect(status().isOk()).andExpect(jsonPath("$.avatarUrl").value(signed));
    }

    @Test
    void adminMeReturnsASignedAvatarUrlOrNoneWhenStorageIsDown() throws Exception {
        String signed = "https://signed.example.test/" + userId + "/a.jpg";
        jdbc.update("UPDATE users SET role = 'admin', avatar_url = ? WHERE user_id = ?", userId + "/a.jpg", userId);
        mvc.perform(as(get("/v1/admin/me"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.avatarUrl").value(signed));

        // Storage lỗi: vẫn vào được app, chỉ không có ảnh
        when(storage.signedUrl(eq(StoragePort.AVATARS_BUCKET), anyString(), any()))
                .thenThrow(new StoragePort.StorageException("down", null));
        mvc.perform(as(get("/v1/admin/me"))).andExpect(status().isOk()).andExpect(jsonPath("$.avatarUrl").isEmpty());
    }
}
