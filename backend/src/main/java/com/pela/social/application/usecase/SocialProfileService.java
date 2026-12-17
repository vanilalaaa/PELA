package com.pela.social.application.usecase;

import com.pela.gamification.application.port.in.BadgeUseCase;
import com.pela.gamification.application.port.in.LearnerStatsUseCase;
import com.pela.gamification.application.port.in.LearnerStatsUseCase.Stats;
import com.pela.identity.application.port.in.AccountUseCase;
import com.pela.identity.application.port.in.AccountUseCase.AccountView;
import com.pela.identity.application.port.in.GetPublicProfilesUseCase.PublicProfile;
import com.pela.identity.application.port.in.UserDirectoryUseCase;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.domain.text.SearchText;
import com.pela.social.application.port.in.SocialProfileUseCase;
import com.pela.social.application.port.in.UserCard;
import com.pela.social.domain.Relation;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class SocialProfileService implements SocialProfileUseCase {

    static final String SEARCH_MIN_CHARS = "social.search_min_chars";
    static final String SEARCH_MAX_RESULTS = "social.search_max_results";

    private final SocialGraph graph;
    private final UserDirectoryUseCase directory;
    private final AccountUseCase accounts;
    private final LearnerStatsUseCase stats;
    private final BadgeUseCase badges;
    private final SettingsPort settings;

    public SocialProfileService(SocialGraph graph, UserDirectoryUseCase directory, AccountUseCase accounts,
            LearnerStatsUseCase stats, BadgeUseCase badges, SettingsPort settings) {
        this.graph = graph;
        this.directory = directory;
        this.accounts = accounts;
        this.stats = stats;
        this.badges = badges;
        this.settings = settings;
    }

    @Override
    public MyProfile me(UUID userId) {
        AccountView account = accounts.account(userId);
        Stats s = stats.stats(userId);
        SocialGraph.View view = graph.of(userId);
        Set<UUID> friends = new HashSet<>();
        Set<UUID> incoming = new HashSet<>();
        view.byOther().forEach((other, f) -> {
            if (f.isAccepted()) {
                friends.add(other);
            } else if (f.relationFor(userId) == Relation.INCOMING) {
                incoming.add(other);
            }
        });
        int friendCount = graph.visibleProfiles(view, friends).size();
        int pending = graph.visibleProfiles(view, incoming).size();
        return new MyProfile(userId, account.fullName(), account.username(), account.avatarUrl(), account.cefrLevel(),
                s.starTotal(), s.currentStreak(), s.wordsMastered(), friendCount, pending,
                badges.featuredBadges(List.of(userId)).getOrDefault(userId, List.of()));
    }

    @Override
    public PublicProfileView profile(UUID viewerId, UUID targetId) {
        SocialGraph.View view = graph.of(viewerId);
        PublicProfile p = graph.visible(view, targetId).orElseThrow(SocialErrors::userNotFound);
        UserCard card = graph.card(view, p);
        return new PublicProfileView(p.userId(), p.fullName(), p.username(), p.avatarUrl(), p.cefrLevel(),
                stats.stats(targetId).currentStreak(),
                badges.featuredBadges(List.of(targetId)).getOrDefault(targetId, List.of()), card.relation(),
                card.requestId());
    }

    @Override
    public List<UserCard> search(UUID viewerId, String query) {
        String q = SearchText.normalize(query);
        int min = settings.requiredInt(SEARCH_MIN_CHARS);
        if (q.codePointCount(0, q.length()) < min) {
            throw SocialErrors.invalid("q", "Query must have at least " + min + " characters");
        }
        SocialGraph.View view = graph.of(viewerId);
        Set<UUID> exclude = new HashSet<>(view.blocked());
        exclude.add(viewerId);
        return directory.search(q, exclude, settings.requiredInt(SEARCH_MAX_RESULTS)).stream()
                .map(p -> graph.card(view, p)).toList();
    }

}
