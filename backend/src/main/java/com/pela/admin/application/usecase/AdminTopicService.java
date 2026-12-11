package com.pela.admin.application.usecase;

import com.pela.admin.application.port.in.AdminTopicUseCase;
import com.pela.identity.application.port.in.UserDirectoryUseCase;
import com.pela.notification.application.port.in.NotifyUseCase;
import com.pela.notification.domain.NotificationType;
import com.pela.roadmap.application.port.in.TopicAdminUseCase;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicDetail;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicEdit;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicFilter;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicPage;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.WordEdit;
import com.pela.shared.application.port.out.AdminAuditPort;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.TransactionPort;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

@Service
public class AdminTopicService implements AdminTopicUseCase {

    private static final Logger log = LoggerFactory.getLogger(AdminTopicService.class);
    static final int NOTIFY_BATCH = 500;
    private static final String TARGET = "topic";

    private final TopicAdminUseCase topics;
    private final UserDirectoryUseCase directory;
    private final NotifyUseCase notify;
    private final AdminAuditPort audit;
    private final TransactionPort tx;
    private final ClockPort clock;

    public AdminTopicService(TopicAdminUseCase topics, UserDirectoryUseCase directory, NotifyUseCase notify,
            AdminAuditPort audit, TransactionPort tx, ClockPort clock) {
        this.topics = topics;
        this.directory = directory;
        this.notify = notify;
        this.audit = audit;
        this.tx = tx;
        this.clock = clock;
    }

    @Override
    public TopicPage list(TopicFilter filter) {
        return topics.list(filter);
    }

    @Override
    public TopicDetail detail(UUID topicId) {
        return topics.detail(topicId);
    }

    @Override
    public void deleteDraft(UUID adminId, UUID topicId) {
        tx.inTransaction(() -> {
            TopicDetail before = topics.deleteDraft(topicId);
            Map<String, Object> detail = new LinkedHashMap<>();
            detail.put("name", before.topic().name());
            detail.put("cefrLevel", before.topic().cefrLevel());
            detail.put("words", before.lessons().stream().mapToInt(l -> l.words().size()).sum());
            audit.record(adminId, "topic.delete", TARGET, topicId.toString(), detail);
            return null;
        });
    }

    @Override
    public TopicDetail update(UUID adminId, UUID topicId, TopicEdit edit) {
        return tx.inTransaction(() -> {
            TopicDetail before = topics.detail(topicId);
            TopicDetail after = topics.update(topicId, edit, clock.now());
            List<UUID> changed = edit.words() == null ? List.of() : edit.words().stream().map(WordEdit::vocabId)
                    .toList();
            Map<String, Object> detail = new LinkedHashMap<>();
            detail.put("before", snapshot(before, changed));
            detail.put("after", snapshot(after, changed));
            audit.record(adminId, "topic.update", TARGET, topicId.toString(), detail);
            return after;
        });
    }

    @Override
    public PublishResult publish(UUID adminId, UUID topicId) {
        TopicDetail published = tx.inTransaction(() -> {
            TopicDetail after = topics.publish(topicId, clock.now());
            audit.record(adminId, "topic.publish", TARGET, topicId.toString(), Map.of(
                    "before", Map.of("status", "draft"), "after", Map.of("status", "published")));
            return after;
        });
        return new PublishResult(published, notifyLearners(published));
    }

    private int notifyLearners(TopicDetail topic) {
        int sent = 0;
        UUID after = null;
        Map<String, Object> payload = Map.of("topicId", topic.topic().topicId().toString(),
                "cefrLevel", topic.topic().cefrLevel());
        String dedupe = "new_content:topic:" + topic.topic().topicId();
        while (true) {
            List<UUID> batch = directory.activeLearnersAtLevel(topic.topic().cefrLevel(), after, NOTIFY_BATCH);
            for (UUID learner : batch) {
                try {
                    if (notify.notify(learner, NotificationType.NEW_CONTENT, payload, dedupe)) {
                        sent++;
                    }
                } catch (RuntimeException e) {
                    log.warn("new_content notification failed: {}", e.getClass().getSimpleName());
                }
            }
            if (batch.size() < NOTIFY_BATCH) {
                return sent;
            }
            after = batch.getLast();
        }
    }

    private static Map<String, Object> snapshot(TopicDetail d, List<UUID> words) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", d.topic().name());
        d.lessons().stream().flatMap(l -> l.words().stream()).filter(w -> words.contains(w.vocabId()))
                .forEach(w -> {
                    Map<String, Object> word = new LinkedHashMap<>();
                    word.put("word", w.word());
                    word.put("meaning", w.meaning());
                    word.put("partOfSpeech", w.partOfSpeech());
                    word.put("ipa", w.ipa());
                    word.put("exampleSentence", w.exampleSentence());
                    word.put("exampleMeaning", w.exampleMeaning());
                    word.put("imageUrl", w.imageUrl());
                    word.put("audioUrl", w.audioUrl());
                    m.put(w.vocabId().toString(), word);
                });
        return m;
    }
}
