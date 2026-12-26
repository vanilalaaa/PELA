package com.pela.identity.application.port.in;

/** Đổi giá trị {@code users.avatar_url} (đường dẫn tệp trong bucket riêng tư) sang URL client hiển thị được. */
public interface AvatarUrlUseCase {

    /** URL ký tạm; null khi chưa có ảnh hoặc Storage lỗi. Giá trị đã là URL http(s) được trả nguyên. */
    String displayUrl(String stored);
}
