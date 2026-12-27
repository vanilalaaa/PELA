package com.pela.roadmap.application.usecase;

import com.pela.roadmap.application.port.in.TopicAdminUseCase;
import com.pela.roadmap.application.port.out.RoadmapAdminPort;
import com.pela.shared.application.usecase.AdminInputs;
import com.pela.shared.domain.Paging;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;

@Service
public class TopicAdminService implements TopicAdminUseCase {

    private final RoadmapAdminPort roadmap;

    public TopicAdminService(RoadmapAdminPort roadmap) {
        this.roadmap = roadmap;
    }

    @Override
    public TopicPage list(TopicFilter f) {
        AdminInputs.requirePaging(f.page(), f.limit());
        if (f.status() != null && !f.status().equals("draft") && !f.status().equals("published")) {
            throw AdminInputs.invalid("status", "status must be draft or published");
        }
        if (f.cefrLevel() != null && !RoadmapDraftValidator.LEVELS.contains(f.cefrLevel())) {
            throw AdminInputs.invalid("cefrLevel", "unknown CEFR level");
        }
        String q = f.q() == null || f.q().isBlank() ? null : f.q().strip();
        return new TopicPage(roadmap.page(f.cefrLevel(), f.status(), q, Paging.offset(f.page(), f.limit()), f.limit()),
                f.page(), f.limit(), roadmap.count(f.cefrLevel(), f.status(), q));
    }

    @Override
    public Map<UUID, String> names(java.util.Collection<UUID> topicIds) {
        return topicIds.isEmpty() ? Map.of() : roadmap.names(topicIds);
    }

    @Override
    public TopicDetail detail(UUID topicId) {
        TopicRow row = roadmap.find(topicId).orElseThrow(TopicAdminService::notFound);
        return new TopicDetail(row, roadmap.lessons(topicId));
    }

    @Override
    public TopicDetail update(UUID topicId, TopicEdit edit, Instant at) {
        TopicDetail before = detail(topicId);
        boolean published = before.topic().status().equals("published");
        List<WordEdit> words = edit.words() == null ? List.of() : edit.words();
        // K24: đã phát hành chỉ sửa meaning, example, IPA, image, audio (không tên, chữ, từ loại)
        if (published && (edit.name() != null
                || words.stream().anyMatch(w -> w.word() != null || w.partOfSpeech() != null))) {
            throw new ConflictException("PUBLISHED_TOPIC_RESTRICTED",
                    "Published topics only allow editing word content (meaning, example, IPA, image, audio)", null);
        }
        if (edit.name() != null && (edit.name().isBlank() || edit.name().strip().length() > RoadmapDraftValidator.NAME_MAX)) {
            throw AdminInputs.invalid("name", "name must be 1.." + RoadmapDraftValidator.NAME_MAX + " characters");
        }
        Set<UUID> own = before.lessons().stream().flatMap(l -> l.words().stream()).map(WordView::vocabId)
                .collect(Collectors.toSet());
        for (WordEdit w : words) {
            if (w.vocabId() == null || !own.contains(w.vocabId())) {
                throw AdminInputs.invalid("words.vocabId", "word does not belong to this topic");
            }
            check(w);
            // K23: từ dùng chung với Topic khác giữ nguyên chữ và từ loại (khoá dùng lại)
            if ((w.word() != null || w.partOfSpeech() != null) && roadmap.usedByOtherTopics(w.vocabId(), topicId)) {
                throw new ConflictException("WORD_SHARED",
                        "Word and part of speech of a word shared with other topics cannot be changed",
                        Map.of("vocabId", w.vocabId()));
            }
        }
        if (edit.name() != null) {
            roadmap.rename(topicId, edit.name().strip(), at);
        }
        words.forEach(roadmap::updateWord);
        roadmap.touch(topicId, at);
        return detail(topicId);
    }

    @Override
    public TopicDetail deleteDraft(UUID topicId) {
        TopicDetail before = detail(topicId);
        if (!roadmap.deleteDraft(topicId)) {
            throw new ConflictException("TOPIC_PUBLISHED", "Only draft topics can be deleted", null);
        }
        return before;
    }

    @Override
    public TopicDetail publish(UUID topicId, Instant at) {
        detail(topicId);
        if (!roadmap.publish(topicId, at)) {
            throw new ConflictException("TOPIC_ALREADY_PUBLISHED", "Topic is already published", null);
        }
        return detail(topicId);
    }

    private static void check(WordEdit w) {
        Map<String, Object[]> limits = Map.of(
                "word", new Object[] {w.word(), RoadmapDraftValidator.WORD_MAX},
                "meaning", new Object[] {w.meaning(), RoadmapDraftValidator.TEXT_MAX},
                "partOfSpeech", new Object[] {w.partOfSpeech(), RoadmapDraftValidator.POS_MAX},
                "ipa", new Object[] {w.ipa(), RoadmapDraftValidator.IPA_MAX},
                "exampleSentence", new Object[] {w.exampleSentence(), RoadmapDraftValidator.TEXT_MAX},
                "exampleMeaning", new Object[] {w.exampleMeaning(), RoadmapDraftValidator.TEXT_MAX});
        limits.forEach((field, pair) -> {
            String v = (String) pair[0];
            if (v != null && (v.isBlank() && (field.equals("word") || field.equals("meaning"))
                    || v.strip().length() > (int) pair[1])) {
                throw AdminInputs.invalid("words." + field, field + " has an invalid length");
            }
        });
        for (String url : new String[] {w.imageUrl(), w.audioUrl()}) {
            if (url != null && !url.isEmpty() && (url.length() > RoadmapDraftValidator.URL_MAX
                    || !url.toLowerCase(java.util.Locale.ROOT).startsWith("https://") || url.length() == 8)) {
                throw AdminInputs.invalid("words.url", "image/audio must be an https URL");
            }
        }
    }

    private static NotFoundException notFound() {
        return new NotFoundException("TOPIC_NOT_FOUND", "Topic not found", null);
    }
}
