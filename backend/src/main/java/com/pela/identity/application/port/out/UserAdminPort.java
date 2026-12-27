package com.pela.identity.application.port.out;

import com.pela.identity.application.port.in.UserAdministrationUseCase.UserQuery;
import com.pela.identity.application.port.in.UserAdministrationUseCase.UserRow;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public interface UserAdminPort {

    /** {@code normalizedQ}: đã chuẩn hoá bằng SearchText, null = không lọc. */
    List<UserRow> searchLearners(UserQuery query, String normalizedQ, int offset);

    long countLearners(UserQuery query, String normalizedQ);

    /** Learner theo trạng thái (active, suspended, pending_deletion). */
    Map<String, Long> learnerStatusCounts();

    List<UserRow> findByIds(Collection<UUID> userIds);

    List<UserRow> admins(String normalizedQ);

    void suspend(Collection<UUID> userIds, Instant until, String reason);

    void unsuspend(Collection<UUID> userIds);

    /** Từ mọi trạng thái trừ pending_deletion; xoá thông tin khoá. @return false nếu không đổi */
    boolean markPendingDeletion(UUID userId, Instant at);

    long totalLearners();

    /** Như {@link #totalLearners()}, chỉ tính created_at trước {@code before}. */
    long learnersRegisteredBefore(Instant before);

    Map<LocalDate, Long> newLearnersPerDay(Instant from, Instant to, ZoneId zone);

    Map<String, Long> learnersByLevel();
}
