package com.pela.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.pela.identity.application.port.out.UserAccountPort;
import com.pela.identity.application.usecase.SuspensionReleaseService;
import com.pela.notification.application.port.out.NotificationStorePort;
import com.pela.notification.application.usecase.PurgeNotificationsService;
import com.pela.rag.application.port.out.PromptCachePort;
import com.pela.rag.application.usecase.RagCacheService;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.sync.application.port.out.SyncChangePort;
import com.pela.sync.application.port.out.SyncConflictPort;
import com.pela.sync.application.port.out.SyncLogPort;
import com.pela.sync.application.usecase.SyncConflictService;
import com.pela.sync.application.usecase.SyncLogPurgeService;
import com.pela.support.MutableClock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Mốc thời gian của các job dọn dẹp và mở khoá: đọc số ngày giữ từ system_setting, tính từ giờ server. */
class RetentionServicesTest {

    private static final Instant NOW = Instant.parse("2026-12-22T03:00:00Z");

    private final MutableClock clock = new MutableClock(NOW);
    private final SettingsPort settings = mock(SettingsPort.class);

    @Test
    void notificationsUseTheConfiguredRetention() {
        NotificationStorePort store = mock(NotificationStorePort.class);
        when(settings.requiredInt("notification.retention_days")).thenReturn(90);
        when(store.deleteCreatedBefore(NOW.minus(Duration.ofDays(90)))).thenReturn(4);
        assertThat(new PurgeNotificationsService(store, settings, clock).purgeExpired()).isEqualTo(4);
    }

    @Test
    void syncLogsAndTombstonesHaveSeparateRetentions() {
        SyncLogPort logs = mock(SyncLogPort.class);
        SyncChangePort changes = mock(SyncChangePort.class);
        when(settings.requiredInt("sync.log_retention_days")).thenReturn(90);
        when(settings.requiredInt("sync.tombstone_retention_days")).thenReturn(30);
        when(logs.deleteBefore(NOW.minus(Duration.ofDays(90)))).thenReturn(2);
        when(changes.deleteTombstonesBefore(NOW.minus(Duration.ofDays(30)))).thenReturn(3);
        assertThat(new SyncLogPurgeService(logs, changes, settings, clock).purgeExpired()).isEqualTo(5);
    }

    @Test
    void syncConflictsAndRagCacheExpireAtServerTime() {
        SyncConflictPort conflicts = mock(SyncConflictPort.class);
        when(conflicts.deleteExpired(NOW)).thenReturn(1);
        assertThat(new SyncConflictService(conflicts, settings, clock, mock(IdGeneratorPort.class)).purgeExpired())
                .isEqualTo(1);
        PromptCachePort cache = mock(PromptCachePort.class);
        when(cache.expireDue(NOW)).thenReturn(7);
        assertThat(new RagCacheService(cache, clock).expireDue()).isEqualTo(7);
    }

    /** UC-16 A2. */
    @Test
    void expiredSuspensionsAreReleasedAtServerTime() {
        UserAccountPort accounts = mock(UserAccountPort.class);
        UUID user = UUID.randomUUID();
        when(accounts.releaseAllExpiredSuspensions(NOW)).thenReturn(2);
        when(accounts.releaseExpiredSuspension(user, NOW)).thenReturn(true);
        SuspensionReleaseService service = new SuspensionReleaseService(accounts, clock);
        assertThat(service.releaseAllExpired()).isEqualTo(2);
        assertThat(service.releaseIfExpired(user)).isTrue();
    }
}
