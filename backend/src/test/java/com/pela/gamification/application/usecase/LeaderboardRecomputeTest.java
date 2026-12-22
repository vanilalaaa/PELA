package com.pela.gamification.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pela.gamification.application.port.out.GamificationStorePort;
import com.pela.gamification.application.port.out.LeaderboardPort;
import com.pela.identity.application.port.in.GetCurrentUserUseCase;
import com.pela.identity.application.port.in.GetPublicProfilesUseCase;
import com.pela.identity.application.port.in.UserDirectoryUseCase;
import com.pela.notification.application.port.in.NotifyUseCase;
import com.pela.notification.domain.NotificationType;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.social.application.port.in.FriendVisibilityUseCase;
import com.pela.support.MutableClock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** BR-12: khi nào tính lại, xếp hạng ai, và báo bị vượt hạng (SI-4). */
class LeaderboardRecomputeTest {

    /** Thứ Ba 22/12/2026 10:00 giờ Việt Nam; tuần bắt đầu 21/12. */
    private static final Instant NOW = Instant.parse("2026-12-22T03:00:00Z");
    private static final LocalDate WEEK = LocalDate.of(2026, 12, 21);
    private static final Instant WEEK_START = Instant.parse("2026-12-20T17:00:00Z");

    private final LeaderboardPort board = mock(LeaderboardPort.class);
    private final UserDirectoryUseCase directory = mock(UserDirectoryUseCase.class);
    private final FriendVisibilityUseCase friends = mock(FriendVisibilityUseCase.class);
    private final NotifyUseCase notifications = mock(NotifyUseCase.class);
    private final SettingsPort settings = mock(SettingsPort.class);
    private final MutableClock clock = new MutableClock(NOW);
    private final LeaderboardService service = new LeaderboardService(board, mock(GamificationStorePort.class), friends,
            mock(GetPublicProfilesUseCase.class), directory,
            new GamificationClock(mock(GetCurrentUserUseCase.class), clock, settings), settings,
            new OvertakeNotifier(friends, notifications));

    @BeforeEach
    void setUp() {
        when(settings.requiredInt("leaderboard.recompute_minutes")).thenReturn(15);
        when(settings.requiredString("leaderboard.timezone")).thenReturn("Asia/Ho_Chi_Minh");
        when(directory.availableIds(anyCollection())).thenAnswer(inv -> new HashSet<>(inv.getArgument(0)));
    }

    @Test
    void recomputesWhenNeverComputedStaleOrANewWeekStarted() {
        when(board.lastComputedAt()).thenReturn(Optional.empty());
        assertThat(service.recomputeIfDue()).isTrue();
        when(board.lastComputedAt()).thenReturn(Optional.of(NOW.minus(Duration.ofMinutes(14))));
        assertThat(service.recomputeIfDue()).isFalse();
        when(board.lastComputedAt()).thenReturn(Optional.of(NOW.minus(Duration.ofMinutes(15))));
        assertThat(service.recomputeIfDue()).isTrue();
        // Vừa qua 00:00 thứ Hai: tính ngay dù lần trước mới 2 phút
        clock.set(WEEK_START.plusSeconds(60));
        when(board.lastComputedAt()).thenReturn(Optional.of(WEEK_START.minusSeconds(60)));
        assertThat(service.recomputeIfDue()).isTrue();
        verify(board, times(3)).recompute(eq(WEEK), eq(WEEK_START), eq(WEEK_START.plus(Duration.ofDays(7))), any(), any());
    }

    @Test
    void ranksOnlyAvailableLearnersInBatches() {
        List<UUID> all = Stream.generate(UUID::randomUUID).limit(1001).toList();
        UUID suspended = all.getFirst();
        when(board.usersWithStars()).thenReturn(all);
        when(directory.availableIds(anyCollection())).thenAnswer(inv -> {
            Set<UUID> ids = new HashSet<>(inv.getArgument(0));
            ids.remove(suspended);
            return ids;
        });
        service.recompute();
        verify(directory, times(2)).availableIds(anyCollection());
        verify(board).recompute(eq(WEEK), any(), any(), eq(NOW), eq(new HashSet<>(all.subList(1, all.size()))));
    }

    @Test
    void overtakenLearnerHearsAboutTheHighestFriendOnly() {
        UUID me = UUID.randomUUID();
        UUID near = UUID.randomUUID();
        UUID top = UUID.randomUUID();
        when(board.weeklyStars(WEEK)).thenReturn(Map.of(me, 5, near, 4), Map.of(me, 5, near, 6, top, 9));
        when(friends.visibleFriendIds(near)).thenReturn(Set.of(me));
        when(friends.visibleFriendIds(top)).thenReturn(Set.of(me));
        service.recompute();
        verify(notifications).notify(me, NotificationType.FRIEND_OVERTAKE,
                Map.of("fromUserId", top.toString(), "periodStart", "2026-12-21"), "friend_overtake:2026-12-22");
        verify(notifications, times(1)).notify(any(), any(), any(), anyString());
    }

    @Test
    void firstBoardOfTheWeekNotifiesNobody() {
        when(board.weeklyStars(WEEK)).thenReturn(Map.of(), Map.of(UUID.randomUUID(), 5));
        service.recompute();
        verify(friends, never()).visibleFriendIds(any());
    }

    @Test
    void notificationProblemsDoNotFailTheRecompute() {
        UUID me = UUID.randomUUID();
        UUID other = UUID.randomUUID();
        when(board.weeklyStars(WEEK)).thenReturn(Map.of(me, 5), Map.of(me, 5, other, 9));
        when(friends.visibleFriendIds(other)).thenReturn(Set.of(me));
        when(notifications.notify(any(), any(), any(), anyString())).thenThrow(new IllegalStateException("down"));
        assertThatCode(service::recompute).doesNotThrowAnyException();
    }
}
