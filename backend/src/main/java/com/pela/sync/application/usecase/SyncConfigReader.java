package com.pela.sync.application.usecase;

import com.pela.onboarding.application.port.in.LearnerPreferencesUseCase;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.generator.RuleBasedItemGenerator;
import com.pela.sync.application.port.in.SyncPullUseCase.Config;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * K37: whitelist cấu hình gửi xuống app. Thêm khoá ở đây thì thêm ở {@code SyncConfig} trong openapi. Mục tiêu phút học là của
 * từng learner nên version cũng theo learner: đổi mục tiêu thì lần kéo sau gửi lại config (API-88).
 */
@Component
class SyncConfigReader {

    private static final int VERSION_LENGTH = 8;

    private final SettingsPort settings;

    private final LearnerPreferencesUseCase preferences;

    SyncConfigReader(SettingsPort settings, LearnerPreferencesUseCase preferences) {
        this.settings = settings;
        this.preferences = preferences;
    }

    Config current(UUID userId) {
        Map<String, Object> values = new TreeMap<>();
        values.put("dailySizeByMinutes", sizes("challenge.daily.size_by_minutes"));
        values.put("weeklySizeByMinutes", sizes("challenge.weekly.size_by_minutes"));
        // null khi learner chưa có mục tiêu: app dùng mức nhỏ nhất, như ChallengePolicy.size
        values.put("dailyGoalMinutes", preferences.dailyGoalMinutes(userId).stream().boxed().findFirst().orElse(null));
        values.put("weeklyMinWords", settings.requiredInt("challenge.weekly.min_words"));
        values.put("defaultEf", settings.requiredDouble("srs.default_ef"));
        values.put("efFloor", settings.requiredDouble("srs.ef_floor"));
        values.put("weakGraduationEf", settings.requiredDouble("srs.weak_graduation_ef"));
        values.put("weakErrorCount", settings.requiredInt("srs.weak_error_count"));
        values.put("reinforceAfterIncorrect", settings.requiredInt("srs.reinforce_after_incorrect"));
        values.put("starBands", ((List<?>) settings.requiredJson("star.bands", List.class)).stream()
                .map(b -> (Map<?, ?>) b)
                .map(b -> new TreeMap<String, Object>(Map.of("minPct", b.get("min_pct"), "stars", b.get("stars"))))
                .toList());
        values.put("generatorVersion", RuleBasedItemGenerator.GENERATOR_VERSION);
        // TreeMap nên chuỗi ổn định: cùng giá trị thì cùng version
        String version = UUID.nameUUIDFromBytes(values.toString().getBytes(StandardCharsets.UTF_8)).toString()
                .substring(0, VERSION_LENGTH);
        return new Config(version, values);
    }

    private Map<String, Object> sizes(String key) {
        Map<String, Object> sorted = new TreeMap<>();
        ((Map<?, ?>) settings.requiredJson(key, Map.class)).forEach((k, v) -> sorted.put(k.toString(), v));
        return sorted;
    }
}
