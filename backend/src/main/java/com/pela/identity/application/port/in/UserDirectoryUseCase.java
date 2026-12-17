package com.pela.identity.application.port.in;

import com.pela.identity.application.port.in.GetPublicProfilesUseCase.PublicProfile;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Người dùng "khả dụng" cho tính năng xã hội (UC-05, SAF-2): learner đang hoạt động. Tài khoản bị đình chỉ, chờ xoá
 * hoặc chưa xác minh không xuất hiện. Quan hệ chặn do module social lọc thêm.
 */
public interface UserDirectoryUseCase {

    Optional<PublicProfile> available(UUID userId);

    Map<UUID, PublicProfile> availableProfiles(Collection<UUID> userIds);

    /** Các id khả dụng trong {@code userIds}; không lấy hồ sơ, không ký URL ảnh. */
    Set<UUID> availableIds(Collection<UUID> userIds);

    /** Tên hiển thị của learner khả dụng; không ký URL ảnh. */
    Optional<String> availableName(UUID userId);

    /** Có tài khoản learner, bất kể trạng thái (kể cả đình chỉ, chờ xoá). */
    boolean learnerExists(UUID userId);

    /** {@code normalizedQuery} đã qua {@code SearchText.normalize}; khớp một phần họ tên hoặc username. */
    List<PublicProfile> search(String normalizedQuery, Set<UUID> excludeIds, int limit);

    /** Learner đang hoạt động theo thứ tự user_id, sau {@code afterUserId} (null = từ đầu) - cho job nhắc học. */
    List<LearnerZone> activeLearnerZones(UUID afterUserId, int limit);

    /** Learner đang hoạt động ở trình độ {@code cefrLevel}, theo user_id tăng dần sau {@code afterUserId}. */
    List<UUID> activeLearnersAtLevel(String cefrLevel, UUID afterUserId, int limit);

    record LearnerZone(UUID userId, String timezone) {
    }
}
