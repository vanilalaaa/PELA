package com.pela.gamification.application.usecase;

import com.pela.gamification.application.port.in.LeaderboardUseCase;
import com.pela.gamification.application.port.in.RecomputeLeaderboardUseCase;
import com.pela.gamification.application.port.out.GamificationStorePort;
import com.pela.gamification.application.port.out.LeaderboardPort;
import com.pela.gamification.domain.LeaderboardWeek;
import com.pela.gamification.domain.RankedEntry;
import com.pela.gamification.domain.WeeklyOvertakes;
import com.pela.identity.application.port.in.GetPublicProfilesUseCase;
import com.pela.identity.application.port.in.GetPublicProfilesUseCase.PublicProfile;
import com.pela.identity.application.port.in.UserDirectoryUseCase;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.social.application.port.in.FriendVisibilityUseCase;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class LeaderboardService implements LeaderboardUseCase, RecomputeLeaderboardUseCase {

    private static final Logger log = LoggerFactory.getLogger(LeaderboardService.class);
    static final String TOP_N_SETTING = "leaderboard.global_top_n";
    static final String RECOMPUTE_MINUTES_SETTING = "leaderboard.recompute_minutes";
    private static final int DIRECTORY_BATCH = 1000;

    private final LeaderboardPort board;
    private final GamificationStorePort store;
    private final FriendVisibilityUseCase friends;
    private final GetPublicProfilesUseCase profiles;
    private final UserDirectoryUseCase directory;
    private final GamificationClock clock;
    private final SettingsPort settings;
    private final OvertakeNotifier overtakes;

    public LeaderboardService(LeaderboardPort board, GamificationStorePort store, FriendVisibilityUseCase friends,
            GetPublicProfilesUseCase profiles, UserDirectoryUseCase directory, GamificationClock clock,
            SettingsPort settings, OvertakeNotifier overtakes) {
        this.overtakes = overtakes;
        this.board = board;
        this.store = store;
        this.friends = friends;
        this.profiles = profiles;
        this.directory = directory;
        this.clock = clock;
        this.settings = settings;
    }

    @Override
    public boolean recomputeIfDue() {
        Duration interval = Duration.ofMinutes(settings.requiredInt(RECOMPUTE_MINUTES_SETTING));
        Optional<Instant> last = board.lastComputedAt();
        Instant now = clock.now();
        LeaderboardWeek week = LeaderboardWeek.containing(now, clock.leaderboardZone());
        // Sang tuần mới thì tính ngay để bảng tuần bắt đầu từ 0 (BR-12)
        boolean newWeek = last.isPresent() && last.get().isBefore(week.from());
        if (last.isPresent() && !newWeek && last.get().plus(interval).isAfter(now)) {
            return false;
        }
        recompute();
        return true;
    }

    @Override
    public void recompute() {
        Instant now = clock.now();
        LeaderboardWeek week = LeaderboardWeek.containing(now, clock.leaderboardZone());
        Map<UUID, Integer> before = board.weeklyStars(week.start());
        board.recompute(week.start(), week.from(), week.to(), now, eligible());
        try {
            overtakes.recomputed(new WeeklyOvertakes(before, board.weeklyStars(week.start())), week.start(),
                    LocalDate.ofInstant(now, clock.leaderboardZone()));
        } catch (RuntimeException e) {
            // Bảng mới đã lưu; thông báo là việc phụ
            log.warn("Overtake check failed: {}", e.getClass().getSimpleName());
        }
    }

    /** K35, SAF-2, BR-33: chỉ xếp hạng learner đang hoạt động; star_event giữ nguyên nên mở khoá thì hiện lại đủ sao. */
    private Set<UUID> eligible() {
        List<UUID> all = board.usersWithStars();
        Set<UUID> out = new HashSet<>();
        for (int i = 0; i < all.size(); i += DIRECTORY_BATCH) {
            out.addAll(directory.availableIds(all.subList(i, Math.min(i + DIRECTORY_BATCH, all.size()))));
        }
        return out;
    }

    @Override
    public LeaderboardView leaderboard(UUID userId, Scope scope, Period period) {
        String p = period == Period.WEEKLY ? LeaderboardPort.WEEKLY : LeaderboardPort.ALL_TIME;
        LocalDate start = period == Period.WEEKLY
                ? LeaderboardWeek.containing(clock.now(), clock.leaderboardZone()).start()
                : LeaderboardPort.ALL_TIME_START;
        Instant computedAt = board.computedAt(p, start).orElse(null);

        List<RankedEntry> ranked;
        RankedEntry mine;
        if (scope == Scope.GLOBAL) {
            ranked = board.top(p, start, settings.requiredInt(TOP_N_SETTING));
            mine = board.entries(p, start, List.of(userId)).stream().findFirst().orElse(null);
        } else {
            Set<UUID> members = new HashSet<>(friends.visibleFriendIds(userId));
            members.add(userId);
            Map<UUID, Integer> stars = new HashMap<>();
            board.entries(p, start, members).forEach(e -> stars.put(e.userId(), e.starTotal()));
            List<RankedEntry> all = new ArrayList<>();
            // Bạn chưa có Star trong kỳ vẫn hiện với 0 sao
            members.forEach(id -> all.add(new RankedEntry(id, stars.getOrDefault(id, 0), 0)));
            ranked = RankedEntry.rank(all);
            mine = ranked.stream().filter(e -> e.userId().equals(userId)).findFirst().orElse(null);
        }

        Set<UUID> ids = new HashSet<>();
        ranked.forEach(e -> ids.add(e.userId()));
        if (mine != null) {
            ids.add(mine.userId());
        }
        Map<UUID, PublicProfile> people = profiles.publicProfiles(ids);
        Map<UUID, List<FeaturedBadge>> featured = ids.isEmpty() ? Map.of() : store.featuredBadges(ids);
        List<Entry> entries = ranked.stream().map(e -> toEntry(e, userId, people, featured)).toList();
        return new LeaderboardView(scope.name().toLowerCase(java.util.Locale.ROOT), p, start, computedAt, entries,
                mine == null ? null : toEntry(mine, userId, people, featured));
    }

    private static Entry toEntry(RankedEntry e, UUID me, Map<UUID, PublicProfile> people,
            Map<UUID, List<FeaturedBadge>> featured) {
        PublicProfile p = people.get(e.userId());
        return new Entry(e.rank(), e.userId(), p == null ? null : p.fullName(), p == null ? null : p.username(),
                p == null ? null : p.avatarUrl(), p == null ? null : p.cefrLevel(), e.starTotal(), featured.getOrDefault(e.userId(), List.of()),
                e.userId().equals(me));
    }
}
