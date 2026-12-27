package com.pela.identity.application.usecase;

import com.pela.identity.application.port.in.AvatarUrlUseCase;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.StoragePort;
import java.time.Duration;
import org.springframework.stereotype.Component;

/**
 * users.avatar_url lưu đường dẫn object trong bucket riêng tư {@link StoragePort#AVATARS_BUCKET}; khi trả cho
 * client thì đổi sang URL ký tạm. Giá trị đã là URL http(s) (dữ liệu seed cũ) được trả nguyên.
 */
@Component
class AvatarLinks implements AvatarUrlUseCase {

    static final String URL_TTL_SETTING = "profile.avatar_url_ttl_sec";

    private final StoragePort storage;
    private final SettingsPort settings;

    AvatarLinks(StoragePort storage, SettingsPort settings) {
        this.storage = storage;
        this.settings = settings;
    }

    @Override
    public String displayUrl(String stored) {
        if (stored == null || stored.isBlank()) {
            return null;
        }
        if (isExternal(stored)) {
            return stored;
        }
        try {
            return storage.signedUrl(StoragePort.AVATARS_BUCKET, stored,
                    Duration.ofSeconds(settings.requiredInt(URL_TTL_SETTING)));
        } catch (StoragePort.StorageException ex) {
            // Không có ảnh vẫn xem được tài khoản
            return null;
        }
    }

    static boolean isExternal(String stored) {
        return stored.startsWith("http://") || stored.startsWith("https://");
    }
}
