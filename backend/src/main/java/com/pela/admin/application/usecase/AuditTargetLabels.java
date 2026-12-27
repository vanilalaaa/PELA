package com.pela.admin.application.usecase;

import com.pela.admin.application.port.out.AdminActionLogPort.Entry;
import com.pela.admin.application.port.out.ImportJobPort;
import com.pela.identity.application.port.in.GetPublicProfilesUseCase;
import com.pela.identity.application.port.in.GetPublicProfilesUseCase.PublicProfile;
import com.pela.listening.application.port.in.ListeningClipAdminUseCase;
import com.pela.roadmap.application.port.in.TopicAdminUseCase;
import com.pela.social.application.port.in.UserReportAdminUseCase;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.stereotype.Component;

/**
 * API-70: tên dễ đọc của đối tượng trong nhật ký, hỏi mỗi module một lần cho cả trang. Báo cáo sự cố không có nhãn vì chỉ có nội
 * dung người học viết.
 */
@Component
public class AuditTargetLabels {

    static final int MAX = 80;

    private final GetPublicProfilesUseCase profiles;
    private final TopicAdminUseCase topics;
    private final ListeningClipAdminUseCase clips;
    private final WritingPromptAdminUseCase prompts;
    private final UserReportAdminUseCase reports;
    private final ImportJobPort imports;

    public AuditTargetLabels(GetPublicProfilesUseCase profiles, TopicAdminUseCase topics, ListeningClipAdminUseCase clips,
            WritingPromptAdminUseCase prompts, UserReportAdminUseCase reports, ImportJobPort imports) {
        this.profiles = profiles;
        this.topics = topics;
        this.clips = clips;
        this.prompts = prompts;
        this.reports = reports;
        this.imports = imports;
    }

    /** log_id → nhãn; không có nhãn thì không có khoá. */
    Map<UUID, String> labels(List<Entry> entries) {
        Map<String, Map<UUID, String>> byEntity = new HashMap<>();
        byEntity.put("user", names(entries, "user", this::userNames));
        byEntity.put("topic", names(entries, "topic", topics::names));
        byEntity.put("listening_clip", names(entries, "listening_clip", clips::titles));
        byEntity.put("question_bank", names(entries, "question_bank", prompts::texts));
        byEntity.put("import_job", names(entries, "import_job", imports::fileNames));
        byEntity.put("user_report", names(entries, "user_report", this::reportedNames));

        Map<UUID, String> labels = new HashMap<>();
        for (Entry e : entries) {
            Map<UUID, String> known = byEntity.get(e.targetEntity());
            UUID id = id(e.targetId());
            String label = known == null || id == null ? null : known.get(id);
            if (label == null && "topic".equals(e.targetEntity()) && e.detail() != null
                    && e.detail().get("name") instanceof String deleted) {
                label = deleted; // Topic nháp đã xoá: tên còn trong nhật ký
            }
            if (label != null && !label.isBlank()) {
                labels.put(e.logId(), shorten(label));
            }
        }
        return labels;
    }

    private static Map<UUID, String> names(List<Entry> entries, String entity,
            Function<Collection<UUID>, Map<UUID, String>> find) {
        Set<UUID> ids = new HashSet<>();
        entries.stream().filter(e -> entity.equals(e.targetEntity())).map(e -> id(e.targetId()))
                .filter(Objects::nonNull).forEach(ids::add);
        return ids.isEmpty() ? Map.of() : find.apply(ids);
    }

    private Map<UUID, String> userNames(Collection<UUID> ids) {
        Map<UUID, String> names = new HashMap<>();
        profiles.publicProfiles(new HashSet<>(ids)).forEach((id, p) -> {
            String name = name(p);
            if (name != null) {
                names.put(id, name);
            }
        });
        return names;
    }

    private Map<UUID, String> reportedNames(Collection<UUID> reportIds) {
        Map<UUID, UUID> targets = reports.reportedUsers(reportIds);
        Map<UUID, String> users = targets.isEmpty() ? Map.of() : userNames(targets.values());
        Map<UUID, String> names = new HashMap<>();
        targets.forEach((report, user) -> {
            if (users.containsKey(user)) {
                names.put(report, users.get(user));
            }
        });
        return names;
    }

    private static String name(PublicProfile p) {
        return p.fullName() == null || p.fullName().isBlank() ? p.username() : p.fullName();
    }

    private static UUID id(String raw) {
        try {
            return raw == null ? null : UUID.fromString(raw);
        } catch (IllegalArgumentException notAnId) {
            return null;
        }
    }

    private static String shorten(String text) {
        String t = text.strip().replaceAll("\\s+", " ");
        return t.length() <= MAX ? t : t.substring(0, MAX - 1) + "…";
    }
}
