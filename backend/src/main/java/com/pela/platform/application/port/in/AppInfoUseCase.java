package com.pela.platform.application.port.in;

import java.util.List;
import java.util.Map;

/** GET /settings/help, /settings/about: nội dung đọc từ system_setting (settings.help, settings.about). */
public interface AppInfoUseCase {

    Help help(String lang);

    About about(String lang);

    record Help(String lang, List<Map<String, Object>> faqs) {
    }

    record About(String lang, String description, String termsUrl, String privacyUrl, String supportEmail) {
    }
}
