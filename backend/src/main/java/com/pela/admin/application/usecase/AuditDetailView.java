package com.pela.admin.application.usecase;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/**
 * API-70: đưa {@code detail} đã lưu (before/after tuỳ loại hành động) về một khuôn khi đọc, nên dòng nhật ký cũ cũng theo khuôn mới
 * mà không phải sửa bảng chỉ được thêm (BR-35).
 */
final class AuditDetailView {

    private AuditDetailView() {
    }

    static Map<String, Object> of(Map<String, Object> stored) {
        Map<String, Object> rest = new LinkedHashMap<>(stored == null ? Map.of() : stored);
        Object before = rest.remove("before");
        Object after = rest.remove("after");
        Map<String, Object> from = fields(before);
        Map<String, Object> to = fields(after);
        // Khoá, ban ghi lý do trong after: đó là lý do của thao tác, không phải trường bị đổi
        Object reason = rest.remove("reason");
        if (reason == null) {
            reason = to.remove("reason");
        }

        List<Map<String, Object>> changes = new ArrayList<>();
        if (before instanceof Map || after instanceof Map) {
            Set<String> names = new LinkedHashSet<>(from.keySet());
            names.addAll(to.keySet());
            names.stream().filter(n -> !Objects.equals(from.get(n), to.get(n)))
                    .forEach(n -> changes.add(change(n, from.get(n), to.get(n))));
        } else if (before != null || after != null) {
            changes.add(change("", before, after));
        }

        Map<String, Object> view = new LinkedHashMap<>();
        if (reason != null) {
            view.put("reason", reason.toString());
        }
        view.put("changes", changes);
        view.putAll(rest);
        return view;
    }

    private static Map<String, Object> fields(Object value) {
        Map<String, Object> fields = new LinkedHashMap<>();
        if (value instanceof Map<?, ?> map) {
            map.forEach((k, v) -> fields.put(String.valueOf(k), v));
        }
        return fields;
    }

    private static Map<String, Object> change(String field, Object before, Object after) {
        Map<String, Object> change = new LinkedHashMap<>();
        change.put("field", field);
        change.put("before", before);
        change.put("after", after);
        return change;
    }
}
