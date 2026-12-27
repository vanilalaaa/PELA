package com.pela.admin.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** API-70: khuôn chung của detail trong nhật ký Admin. */
class AuditDetailViewTest {

    private static Map<String, Object> change(String field, Object before, Object after) {
        Map<String, Object> c = new HashMap<>();
        c.put("field", field);
        c.put("before", before);
        c.put("after", after);
        return c;
    }

    @Test
    void listsOnlyChangedFieldsAndKeepsExtraKeys() {
        var view = AuditDetailView.of(Map.of("before", Map.of("status", "active", "title", "A"),
                "after", Map.of("status", "retired", "title", "A"), "ragCacheExpired", 2));
        assertThat(view).containsEntry("changes", List.of(change("status", "active", "retired")))
                .containsEntry("ragCacheExpired", 2).doesNotContainKeys("before", "after", "reason");
    }

    @Test
    void liftsTheReasonOutOfTheChangedFields() {
        var view = AuditDetailView.of(Map.of("before", Map.of("status", "active"),
                "after", Map.of("status", "suspended", "reason", "spam")));
        assertThat(view).containsEntry("reason", "spam")
                .containsEntry("changes", List.of(change("status", "active", "suspended")));
        assertThat(AuditDetailView.of(Map.of("reason", "reported_user_deleted")))
                .containsEntry("reason", "reported_user_deleted").containsEntry("changes", List.of());
    }

    @Test
    void handlesMissingSidesPlainValuesAndEmptyDetail() {
        assertThat(AuditDetailView.of(Map.of("after", Map.of("title", "New"))).get("changes"))
                .isEqualTo(List.of(change("title", null, "New")));
        assertThat(AuditDetailView.of(Map.of("before", List.of(1), "after", List.of(2))).get("changes"))
                .isEqualTo(List.of(change("", List.of(1), List.of(2))));
        assertThat(AuditDetailView.of(null)).isEqualTo(Map.of("changes", List.of()));
    }
}
