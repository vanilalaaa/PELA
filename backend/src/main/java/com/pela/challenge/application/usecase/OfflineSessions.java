package com.pela.challenge.application.usecase;

import com.pela.challenge.application.port.in.ChallengeUseCase.OfflineItem;
import com.pela.challenge.application.port.in.ChallengeUseCase.OfflineSession;
import com.pela.challenge.domain.ChallengeItem;
import com.pela.challenge.domain.ChallengePolicy;
import com.pela.challenge.domain.ChallengeSession;
import com.pela.challenge.domain.ChallengeType;
import com.pela.shared.domain.assessment.AssessmentQuestion;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.shared.domain.generator.GradableQuestionSpec;
import com.pela.shared.domain.generator.McqDirection;
import com.pela.shared.domain.generator.Mulberry32;
import com.pela.shared.domain.generator.QuestionType;
import com.pela.shared.domain.generator.RuleBasedItemGenerator;
import com.pela.shared.domain.generator.VocabEntry;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * UC-21 A1, ADR 0014: dựng lại phiên do app sinh lúc offline. Chỉ nhận id đúng seed (learner, ngày, loại) và câu khớp từ
 * vựng learner được xem; đáp án đúng do server suy từ kho từ, không lấy từ client (BR-23).
 */
final class OfflineSessions {

    private static final Set<String> SOURCES = Set.of("due_review", "weak", "new_vocab");

    private OfflineSessions() {
    }

    static ChallengeSession build(UUID userId, UUID sessionId, OfflineSession offline, LocalDate completedOn,
            Function<Set<UUID>, List<VocabEntry>> vocabulary, Instant now) {
        ChallengeType type = switch (offline.type()) {
            case "daily" -> ChallengeType.DAILY;
            case "weekly" -> ChallengeType.WEEKLY;
            default -> throw invalid("type");
        };
        // Chủ nhật có thể là Daily (K9); Weekly thì chỉ Chủ nhật (BR-17)
        if (type == ChallengeType.WEEKLY && ChallengePolicy.typeOn(offline.challengeDate()) != ChallengeType.WEEKLY) {
            throw invalid("type");
        }
        if (!offline.challengeDate().equals(completedOn)) {
            throw invalid("challengeDate");
        }
        int seed = ChallengePolicy.seed(userId, offline.challengeDate(), type);
        if (!Mulberry32.deterministicQuestionId(seed, 0).equals(sessionId)) {
            throw invalid("sessionId");
        }
        Map<UUID, VocabEntry> words = vocabulary
                .apply(offline.items().stream().map(OfflineItem::vocabId).collect(Collectors.toSet())).stream()
                .collect(Collectors.toMap(VocabEntry::vocabId, Function.identity()));
        Set<Integer> positions = new HashSet<>();
        List<ChallengeItem> items = new ArrayList<>();
        for (OfflineItem item : offline.items().stream().sorted(Comparator.comparingInt(OfflineItem::position)).toList()) {
            if (!positions.add(item.position())
                    || !Mulberry32.deterministicQuestionId(seed, item.position()).equals(item.itemId())
                    || !SOURCES.contains(item.source())) {
                throw invalid("items");
            }
            items.add(new ChallengeItem(item.position(), item.source(), question(item, words.get(item.vocabId())), null,
                    null, null));
        }
        return new ChallengeSession(sessionId, userId, type, offline.challengeDate(), ChallengeSession.IN_PROGRESS, null,
                now, null, items);
    }

    private static AssessmentQuestion question(OfflineItem item, VocabEntry word) {
        if (word == null) {
            throw invalid("items");
        }
        GradableQuestionSpec spec;
        try {
            spec = new GradableQuestionSpec(QuestionType.fromCode(item.type()), McqDirection.fromCode(item.direction()),
                    item.options());
        } catch (IllegalArgumentException e) {
            throw invalid("items");
        }
        if (!RuleBasedItemGenerator.isPayloadConsistentWithVocab(spec, word)) {
            throw invalid("items");
        }
        return new AssessmentQuestion(item.itemId(), item.position(), item.vocabId(), item.type(),
                spec.direction() == null ? null : spec.direction().name(), item.prompt(), item.options(), null, null,
                RuleBasedItemGenerator.expectedAnswerForVocab(spec, word), word.word(), word.meaning(),
                word.exampleSentence(), word.audioUrl());
    }

    static ValidationFailedException invalid(String field) {
        return new ValidationFailedException("OFFLINE_SESSION_INVALID", "Offline challenge session is not valid",
                Map.of("field", field));
    }
}
