package com.pela.onboarding;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pela.onboarding.application.port.in.SurveyMappingAdminUseCase;
import com.pela.onboarding.application.port.in.SurveyMappingAdminUseCase.RuleInput;
import com.pela.support.PostgresIntegrationTest;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

/** Admin.Roadmap.SurveyMapping (K27). Khôi phục bảng luật gốc sau mỗi test (DB dùng chung). */
@AutoConfigureMockMvc
class SurveyMappingAdminIT extends PostgresIntegrationTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    SurveyMappingAdminUseCase mapping;

    UUID admin;
    UUID learner;
    List<RuleInput> original;

    @BeforeEach
    void setUp() {
        admin = user("admin");
        learner = user("learner");
        original = mapping.view().rules().stream().map(r -> new RuleInput(r.pattern(), r.cefrLevel())).toList();
    }

    @AfterEach
    void restore() {
        mapping.replace(admin, original);
    }

    UUID user(String role) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO auth.users (id, email) VALUES (?, ?)", id, "sm-" + id + "@example.test");
        jdbc.update("UPDATE users SET role = ?, status = 'active' WHERE user_id = ?", role, id);
        return id;
    }

    ResultActions call(UUID as, MockHttpServletRequestBuilder r) throws Exception {
        return mvc.perform(r.with(jwt().jwt(j -> j.subject(as.toString()))));
    }

    ResultActions putRules(String json) throws Exception {
        return call(admin, put("/v1/admin/survey-mapping").contentType(MediaType.APPLICATION_JSON).content(json));
    }

    @Test
    void readsQuestionsAndRulesAndReplacesTheTable() throws Exception {
        call(admin, get("/v1/admin/survey-mapping")).andExpect(status().isOk())
                .andExpect(jsonPath("$.questions[?(@.fieldKey == 'self_assessed_level')].options").exists())
                .andExpect(jsonPath("$.rules[-1].pattern").isEmpty());
        call(learner, get("/v1/admin/survey-mapping")).andExpect(status().isForbidden());

        putRules("""
                {"rules":[{"pattern":{"occupation":"working","self_assessed_level":"B2"},"cefrLevel":"B1"},
                          {"pattern":{"self_assessed_level":"B2"},"cefrLevel":"B2"},
                          {"pattern":{},"cefrLevel":"A1"}]}
                """).andExpect(status().isOk())
                .andExpect(jsonPath("$.rules.length()").value(3))
                .andExpect(jsonPath("$.rules[0].priority").value(1))
                .andExpect(jsonPath("$.rules[0].cefrLevel").value("B1"));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM survey_level_rule WHERE is_active", Integer.class))
                .isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM admin_action_log WHERE action_type = "
                + "'survey_mapping.update' AND admin_id = ?", Integer.class, admin)).isEqualTo(1);
    }

    @Test
    void rejectsInvalidTables() throws Exception {
        putRules("""
                {"rules":[{"pattern":{},"cefrLevel":"A1"},{"pattern":{"hobby":"x"},"cefrLevel":"Z9"},
                          {"pattern":{"self_assessed_level":"D1"},"cefrLevel":"B1"}]}
                """).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.details[0].code").value("DEFAULT_RULE_NOT_LAST"))
                .andExpect(jsonPath("$.error.details[1].code").value("CEFR_INVALID"))
                .andExpect(jsonPath("$.error.details[2].code").value("UNKNOWN_FIELD"))
                .andExpect(jsonPath("$.error.details[3].code").value("UNKNOWN_OPTION"));
        putRules("{\"rules\":[{\"pattern\":{\"self_assessed_level\":\"B2\"},\"cefrLevel\":\"B2\"}]}")
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.details[0].code").value("DEFAULT_RULE_REQUIRED"));
        putRules("""
                {"rules":[{"pattern":{"self_assessed_level":"B2"},"cefrLevel":"B2"},
                          {"pattern":{"self_assessed_level":"B2"},"cefrLevel":"B1"},{"pattern":{},"cefrLevel":"A1"}]}
                """).andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.error.details[0].code").value("DUPLICATE_PATTERN"));
    }
}
