package com.pela.platform.application.usecase;

import com.pela.platform.application.port.in.AppInfoUseCase;
import com.pela.shared.application.port.out.SettingsPort;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

@Service
public class AppInfoService implements AppInfoUseCase {

    static final String HELP = "settings.help";
    static final String ABOUT = "settings.about";
    static final String DEFAULT_LANG = "vi";

    private final SettingsPort settings;

    public AppInfoService(SettingsPort settings) {
        this.settings = settings;
    }

    @Override
    @SuppressWarnings("unchecked")
    public Help help(String lang) {
        Map<String, Object> all = settings.requiredJson(HELP, Map.class);
        String l = pick(all, lang);
        Map<String, Object> section = (Map<String, Object>) all.getOrDefault(l, Map.of());
        return new Help(l, (List<Map<String, Object>>) section.getOrDefault("faqs", List.of()));
    }

    @Override
    @SuppressWarnings("unchecked")
    public About about(String lang) {
        Map<String, Object> all = settings.requiredJson(ABOUT, Map.class);
        String l = pick(all, lang);
        Map<String, Object> section = (Map<String, Object>) all.getOrDefault(l, Map.of());
        return new About(l, (String) section.get("description"), (String) all.get("termsUrl"),
                (String) all.get("privacyUrl"), (String) all.get("supportEmail"));
    }

    /** Ngôn ngữ không có nội dung thì dùng tiếng Việt. */
    static String pick(Map<String, Object> all, String lang) {
        return lang != null && all.get(lang) instanceof Map ? lang : DEFAULT_LANG;
    }
}
