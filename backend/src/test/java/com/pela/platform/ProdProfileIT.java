package com.pela.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pela.support.PgvectorContainer;
import java.io.IOException;
import java.util.List;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.env.MutablePropertySources;
import org.springframework.core.env.PropertySource;
import org.springframework.core.env.PropertySourcesPropertyResolver;
import org.springframework.core.io.FileSystemResource;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.EnumerablePropertySource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.junit.jupiter.Testcontainers;

/** application-prod.yml thật: khởi động được chỉ với biến môi trường, tắt Swagger, CORS theo CORS_ALLOWED_ORIGINS. */
@ActiveProfiles("prod")
@SpringBootTest(properties = {
        "FLYWAY_LOCATIONS=classpath:db/stub,filesystem:../db/migrations",
        "SUPABASE_JWT_ISSUER=https://example.invalid/auth/v1",
        "SUPABASE_JWKS_URL=https://example.invalid/auth/v1/.well-known/jwks.json",
        "SUPABASE_URL=https://example.invalid", "SUPABASE_ANON_KEY=test", "SUPABASE_SERVICE_ROLE_KEY=test",
        "GEMINI_API_KEY=test", "CORS_ALLOWED_ORIGINS=https://admin.example.test"})
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
class ProdProfileIT {

    private static final List<String> REQUIRED = List.of("spring.datasource.url", "spring.datasource.username",
            "spring.datasource.password", "spring.security.oauth2.resourceserver.jwt.issuer-uri",
            "spring.security.oauth2.resourceserver.jwt.jwk-set-uri", "pela.cors.allowed-origins", "pela.supabase.url",
            "pela.supabase.anon-key", "pela.supabase.service-role-key", "pela.gemini.api-key");

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registry) throws IOException {
        // application.yml của test che bản thật cùng tên. Chỉ lấy khối management của bản thật: nạp cả tệp thì Spring đọc
        // luôn backend/.env và test sẽ dùng tài khoản SMTP, Firebase thật.
        var real = (EnumerablePropertySource<?>) new YamlPropertySourceLoader()
                .load("real", new FileSystemResource("src/main/resources/application.yml")).get(0);
        for (String name : real.getPropertyNames()) {
            if (name.startsWith("management.")) {
                registry.add(name, () -> real.getProperty(name));
            }
        }
        registry.add("DB_URL", () -> PgvectorContainer.jdbcUrlFor("prod_profile_check"));
        registry.add("DB_USER", () -> PgvectorContainer.instance().getUsername());
        registry.add("DB_PASSWORD", () -> PgvectorContainer.instance().getPassword());
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    Flyway flyway;

    @Test
    void startsWithMigrationsOnlyAndHealthIsPublic() throws Exception {
        assertThat(flyway.info().pending()).isEmpty();
        assertThat(flyway.info().all()).noneMatch(m -> m.getScript().contains("seed"));
        // Trạng thái sống không phụ thuộc Storage và mail: Supabase lỗi không làm container bị khởi động lại
        mvc.perform(get("/actuator/health/liveness")).andExpect(status().isOk());
        // Supabase giả (example.invalid) không kết nối được nên storage DOWN; không lộ chi tiết kể cả với learner đã đăng nhập
        mvc.perform(get("/actuator/health")).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.components.db.status").value("UP"))
                .andExpect(jsonPath("$.components.mail.status").value("UNKNOWN"))
                .andExpect(jsonPath("$.components.storage.status").value("DOWN"))
                .andExpect(jsonPath("$.components.storage.details").doesNotExist());
        mvc.perform(get("/actuator/health").with(jwt())).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.components.storage.status").value("DOWN"))
                .andExpect(jsonPath("$.components.storage.details").doesNotExist());
    }

    /** Bản triển khai dùng chung DB đã nạp seed dev nhưng image không có db/seed: vẫn phải khởi động được. */
    @Test
    void migratesADatabaseThatAlreadyHasTheDevSeed() {
        String url = PgvectorContainer.jdbcUrlFor("prod_profile_seeded");
        var c = PgvectorContainer.instance();
        Flyway.configure().dataSource(url, c.getUsername(), c.getPassword())
                .locations("classpath:db/stub", "filesystem:../db/migrations", "filesystem:../db/seed").load().migrate();

        Flyway prod = Flyway.configure().configuration(flyway.getConfiguration())
                .dataSource(url, c.getUsername(), c.getPassword()).load();

        assertThat(prod.info().applied()).anyMatch(m -> m.getScript().equals("R__dev_seed.sql"));
        assertThat(prod.migrate().migrationsExecuted).isZero();
    }

    @Test
    void swaggerIsClosed() throws Exception {
        for (String path : List.of("/v3/api-docs", "/swagger-ui.html", "/swagger-ui/index.html")) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
        }
    }

    @Test
    void corsAllowsOnlyTheConfiguredOrigin() throws Exception {
        mvc.perform(options("/v1/me").header("Origin", "https://admin.example.test")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://admin.example.test"));
        mvc.perform(options("/v1/me").header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isForbidden());
    }

    /** Thiếu biến bắt buộc thì không khởi động thay vì chạy với giá trị mặc định. */
    @Test
    void requiredValuesHaveNoDefault() throws Exception {
        PropertySource<?> yml = new YamlPropertySourceLoader()
                .load("prod", new FileSystemResource("src/main/resources/application-prod.yml")).get(0);
        MutablePropertySources sources = new MutablePropertySources();
        sources.addFirst(yml);
        PropertySourcesPropertyResolver resolver = new PropertySourcesPropertyResolver(sources);
        for (String key : REQUIRED) {
            assertThatThrownBy(() -> resolver.resolveRequiredPlaceholders((String) yml.getProperty(key)))
                    .as(key).isInstanceOf(IllegalArgumentException.class);
        }
    }
}
