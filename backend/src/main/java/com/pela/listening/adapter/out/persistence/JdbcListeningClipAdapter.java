package com.pela.listening.adapter.out.persistence;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pela.listening.application.port.in.ListeningClipAdminUseCase.ClipSummary;
import com.pela.listening.application.port.out.ListeningClipPort;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class JdbcListeningClipAdapter implements ListeningClipPort {

    private static final ObjectMapper JSON = new ObjectMapper();
    /** Bài learner chọn được: đã phát hành, có audio, còn ít nhất một câu hỏi active. */
    private static final String PLAYABLE = """
            c.status = 'published' AND c.audio_url NOT LIKE 'pending://%'
            AND EXISTS (SELECT 1 FROM question_bank q WHERE q.clip_id = c.clip_id AND q.status = 'active')
            """;

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;

    public JdbcListeningClipAdapter(JdbcTemplate jdbc, TransactionTemplate tx) {
        this.jdbc = jdbc;
        this.tx = tx;
    }

    @Override
    public Map<UUID, String> titles(java.util.Collection<UUID> clipIds) {
        Map<UUID, String> found = new java.util.HashMap<>();
        jdbc.query("SELECT clip_id, title FROM listening_clip WHERE clip_id = ANY (?)",
                ps -> ps.setArray(1, ps.getConnection().createArrayOf("uuid", clipIds.toArray())),
                rs -> {
                    found.put(rs.getObject(1, UUID.class), rs.getString(2));
                });
        return found;
    }

    private static final String ADMIN_FILTER = """
             WHERE (CAST(? AS text) IS NULL OR c.status = ?)
               AND (CAST(? AS text) IS NULL OR c.topic = ?)
               AND (CAST(? AS text) IS NULL OR c.cefr_level = ?)
               AND (CAST(? AS text) IS NULL OR position(lower(?) IN lower(c.title)) > 0)
            """;

    private static Object[] filterArgs(String status, String topic, String level, String q, Object... more) {
        Object[] all = java.util.Arrays.copyOf(new Object[] {status, status, topic, topic, level, level, q, q},
                8 + more.length);
        System.arraycopy(more, 0, all, 8, more.length);
        return all;
    }

    /** Tên trường của client không bao giờ ghép vào SQL. */
    private static String orderBy(String field, boolean ascending) {
        String column = switch (field) {
            case "title" -> "lower(c.title)";
            case "topic" -> "lower(c.topic)";
            case "cefrLevel" -> "c.cefr_level";
            case "questionCount" -> "question_count";
            case "durationSec" -> "c.duration_sec";
            case "orderIndex" -> "c.order_index";
            case "createdAt" -> "c.created_at";
            default -> throw new IllegalArgumentException("Unknown sort field");
        };
        return " ORDER BY " + column + (ascending ? " ASC" : " DESC") + " NULLS LAST, c.clip_id";
    }

    @Override
    public List<ClipSummary> page(String status, String topic, String cefrLevel, String q, String sortField,
            boolean ascending, int offset, int limit) {
        return jdbc.query("""
                SELECT c.clip_id, c.title, c.topic, c.cefr_level, c.order_index, c.status, c.duration_sec,
                       (SELECT count(*) FROM question_bank q WHERE q.clip_id = c.clip_id)::int AS question_count,
                       c.created_at, c.retired_at, c.audio_url NOT LIKE 'pending://%'
                FROM listening_clip c
                """ + ADMIN_FILTER + orderBy(sortField, ascending) + " LIMIT ? OFFSET ?",
                (rs, i) -> new ClipSummary(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                        rs.getString(4), rs.getInt(5), rs.getString(6), (Integer) rs.getObject(7), rs.getBoolean(11),
                        rs.getInt(8), rs.getTimestamp(9).toInstant(),
                        rs.getTimestamp(10) == null ? null : rs.getTimestamp(10).toInstant()),
                filterArgs(status, topic, cefrLevel, q, limit, offset));
    }

    @Override
    public long count(String status, String topic, String cefrLevel, String q) {
        Long n = jdbc.queryForObject("SELECT count(*) FROM listening_clip c" + ADMIN_FILTER, Long.class,
                filterArgs(status, topic, cefrLevel, q));
        return n == null ? 0 : n;
    }

    @Override
    public List<TopicProgress> topics(UUID userId, String level) {
        return jdbc.query("""
                SELECT c.topic, count(*), count(best.clip_id), max(best.stars)
                FROM listening_clip c
                LEFT JOIN (SELECT clip_id, max(COALESCE(stars_earned, 0)) AS stars FROM listening_session
                           WHERE user_id = ? AND completed_at IS NOT NULL GROUP BY clip_id) best
                       ON best.clip_id = c.clip_id
                WHERE c.cefr_level = ? AND
                """ + PLAYABLE + " GROUP BY c.topic ORDER BY c.topic",
                (rs, i) -> new TopicProgress(rs.getString(1), rs.getInt(2), rs.getInt(3), (Integer) rs.getObject(4)),
                userId, level);
    }

    @Override
    public List<PlayableClip> playableClips(String topic, String level) {
        return jdbc.query("""
                SELECT c.clip_id, c.title, c.order_index, c.duration_sec,
                       (SELECT count(*) FROM question_bank q WHERE q.clip_id = c.clip_id AND q.status = 'active')
                FROM listening_clip c
                WHERE c.cefr_level = ? AND c.topic = ?
                """ + " AND " + PLAYABLE + " ORDER BY c.order_index",
                (rs, i) -> new PlayableClip(rs.getObject(1, UUID.class), rs.getString(2), rs.getInt(3),
                        (Integer) rs.getObject(4), rs.getInt(5)),
                level, topic);
    }

    @Override
    public Optional<StoredClip> find(UUID clipId) {
        List<StoredQuestion> questions = jdbc.query("""
                SELECT question_id, question_type, question_text, payload::text, status
                FROM question_bank WHERE clip_id = ? AND question_purpose = 'listening'
                ORDER BY created_at, question_id
                """, (rs, i) -> {
                    JsonNode payload = read(rs.getString(4), JsonNode.class);
                    List<String> options = new ArrayList<>();
                    payload.path("options").forEach(o -> options.add(o.asText()));
                    return new StoredQuestion(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), options,
                            payload.path("answer").asText(null), payload.path("explanation").asText(null),
                            payload.path("evidenceLine").isInt() ? payload.path("evidenceLine").asInt() : null,
                            rs.getString(5));
                }, clipId);
        return jdbc.query("""
                SELECT clip_id, title, topic, cefr_level, order_index, audio_url, duration_sec, transcript::text,
                       voice_config::text, tts_model, audio_format, status, retired_at
                FROM listening_clip WHERE clip_id = ?
                """, (rs, i) -> new StoredClip(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                rs.getString(4), rs.getInt(5), rs.getString(6), (Integer) rs.getObject(7),
                read(rs.getString(8), new TypeReference<List<Line>>() { }),
                read(rs.getString(9), new TypeReference<LinkedHashMap<String, String>>() { }),
                rs.getString(10), rs.getString(11), rs.getString(12),
                rs.getTimestamp(13) == null ? null : rs.getTimestamp(13).toInstant(), questions), clipId)
                .stream().findFirst();
    }

    @Override
    public int insert(NewClip clip) {
        return tx.execute(status -> {
            // Hai lần lưu đồng thời cùng topic + cấp không lấy trùng order_index
            lockGroups(new Group(clip.topic(), clip.cefrLevel()));
            int next = nextIndex(new Group(clip.topic(), clip.cefrLevel()));
            jdbc.update("""
                    INSERT INTO listening_clip (clip_id, topic, title, cefr_level, order_index, audio_url, duration_sec,
                                                transcript, voice_config, tts_model, audio_format, status,
                                                import_job_id, created_by, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?::jsonb, ?, ?, 'published', ?, ?, ?)
                    """, clip.clipId(), clip.topic(), clip.title(), clip.cefrLevel(), next, clip.audioPath(),
                    clip.durationSec(), write(clip.transcript()), write(clip.voices()), clip.ttsModel(),
                    clip.audioFormat(), clip.importJobId(), clip.createdBy(), Timestamp.from(clip.createdAt()));
            // created_at tăng dần theo thứ tự câu hỏi trong file để find() giữ đúng thứ tự
            for (int i = 0; i < clip.questions().size(); i++) {
                NewQuestion q = clip.questions().get(i);
                jdbc.update("""
                        INSERT INTO question_bank (question_id, clip_id, question_text, question_type, question_purpose,
                                                   payload, topic, cefr_level, status, import_job_id, created_by,
                                                   created_at)
                        VALUES (?, ?, ?, ?, 'listening', ?::jsonb, ?, ?, 'active', ?, ?, ?)
                        """, q.questionId(), clip.clipId(), q.text(), q.type(), write(payload(q.options(), q.answer(),
                        q.explanation(), q.evidenceLine())), clip.topic(), clip.cefrLevel(), clip.importJobId(), clip.createdBy(),
                        Timestamp.from(clip.createdAt().plusMillis(i)));
            }
            return next;
        });
    }

    private record Group(String topic, String cefrLevel) {
        String lockKey() {
            return "listening_clip:" + cefrLevel + ":" + topic;
        }
    }

    /** Khoá theo một thứ tự cố định để hai lần chuyển nhóm ngược chiều nhau không khoá chéo. */
    private void lockGroups(Group... groups) {
        Arrays.stream(groups).map(Group::lockKey).distinct().sorted().forEach(key ->
                jdbc.query("SELECT pg_advisory_xact_lock(hashtext(?))", rs -> {
                }, key));
    }

    private int nextIndex(Group g) {
        Integer next = jdbc.queryForObject(
                "SELECT COALESCE(max(order_index), 0) + 1 FROM listening_clip WHERE cefr_level = ? AND topic = ?",
                Integer.class, g.cefrLevel(), g.topic());
        return next == null ? 1 : next;
    }

    private List<UUID> idsInOrder(Group g, boolean published) {
        return jdbc.queryForList("""
                SELECT clip_id FROM listening_clip
                WHERE cefr_level = ? AND topic = ? AND (status = 'published') = ? ORDER BY order_index
                """, UUID.class, g.cefrLevel(), g.topic(), published);
    }

    /** Ghi 1..n. Đổi sang số âm trước vì UNIQUE (cefr_level, topic, order_index) kiểm ngay từng dòng. */
    private void writeOrder(Group g, List<UUID> ids) {
        jdbc.update("UPDATE listening_clip SET order_index = -order_index WHERE cefr_level = ? AND topic = ?",
                g.cefrLevel(), g.topic());
        List<Object[]> rows = new ArrayList<>();
        for (int i = 0; i < ids.size(); i++) {
            rows.add(new Object[] {i + 1, ids.get(i)});
        }
        jdbc.batchUpdate("UPDATE listening_clip SET order_index = ? WHERE clip_id = ?", rows);
    }

    @Override
    public Optional<List<UUID>> reorder(String topic, String cefrLevel, List<UUID> clipIds) {
        Group group = new Group(topic, cefrLevel);
        return tx.execute(status -> {
            lockGroups(group);
            List<UUID> before = idsInOrder(group, true);
            if (before.isEmpty() || before.size() != clipIds.size() || !Set.copyOf(before).equals(new HashSet<>(clipIds))) {
                return Optional.<List<UUID>>empty();
            }
            List<UUID> all = new ArrayList<>(clipIds);
            all.addAll(idsInOrder(group, false));
            writeOrder(group, all);
            return Optional.of(before);
        });
    }

    @Override
    public void move(UUID clipId, String topic, String cefrLevel) {
        Group target = new Group(topic, cefrLevel);
        tx.executeWithoutResult(status -> {
            Group source = groupOf(clipId);
            lockGroups(source, target);
            if (!groupOf(clipId).equals(source)) {
                // Admin khác vừa chuyển bài này trong lúc chờ khoá
                throw new ConflictException("CLIP_MOVED", "The clip was moved by another admin; reload and try again",
                        null);
            }
            if (source.equals(target)) {
                return;
            }
            jdbc.update("UPDATE listening_clip SET topic = ?, cefr_level = ?, order_index = ? WHERE clip_id = ?", topic,
                    cefrLevel, nextIndex(target), clipId);
            jdbc.update("UPDATE question_bank SET topic = ?, cefr_level = ? WHERE clip_id = ?", topic, cefrLevel, clipId);
            writeOrder(source, jdbc.queryForList(
                    "SELECT clip_id FROM listening_clip WHERE cefr_level = ? AND topic = ? ORDER BY order_index",
                    UUID.class, source.cefrLevel(), source.topic()));
        });
    }

    @Override
    public void lockForEdit(UUID clipId) {
        jdbc.query("SELECT pg_advisory_xact_lock(hashtext(?))", rs -> {
        }, "listening_clip_edit:" + clipId);
    }

    private Group groupOf(UUID clipId) {
        return jdbc.query("SELECT topic, cefr_level FROM listening_clip WHERE clip_id = ?",
                (rs, i) -> new Group(rs.getString(1), rs.getString(2)), clipId).stream().findFirst()
                .orElseThrow(() -> new NotFoundException("CLIP_NOT_FOUND", "Listening clip not found", null));
    }

    @Override
    public void update(UUID clipId, ClipChange change, List<QuestionChange> questions) {
        tx.executeWithoutResult(status -> {
            jdbc.update("""
                    UPDATE listening_clip
                    SET title = ?, transcript = ?::jsonb, voice_config = ?::jsonb,
                        audio_url = COALESCE(?, audio_url), duration_sec = COALESCE(?, duration_sec),
                        tts_model = COALESCE(?, tts_model), audio_format = COALESCE(?, audio_format)
                    WHERE clip_id = ?
                    """, change.title(), write(change.transcript()), write(change.voices()), change.audioPath(),
                    change.durationSec(), change.ttsModel(), change.audioFormat(), clipId);
            for (QuestionChange q : questions) {
                jdbc.update("""
                        UPDATE question_bank SET question_text = ?, payload = ?::jsonb
                        WHERE question_id = ? AND clip_id = ?
                        """, q.text(), write(payload(q.options(), q.answer(), q.explanation(), q.evidenceLine())),
                        q.questionId(), clipId);
            }
        });
    }

    @Override
    public void retire(UUID clipId, Instant at) {
        tx.executeWithoutResult(status -> {
            jdbc.update("UPDATE listening_clip SET status = 'retired', retired_at = ? WHERE clip_id = ? AND status <> 'retired'",
                    Timestamp.from(at), clipId);
            jdbc.update("UPDATE question_bank SET status = 'retired', retired_at = ? WHERE clip_id = ? AND status = 'active'",
                    Timestamp.from(at), clipId);
        });
    }

    private static Map<String, Object> payload(List<String> options, String answer, String explanation,
            Integer evidenceLine) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("options", options);
        payload.put("answer", answer);
        payload.put("explanation", explanation);
        payload.put("evidenceLine", evidenceLine);
        return payload;
    }

    private static String write(Object value) {
        try {
            return JSON.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static <T> T read(String json, Class<T> type) {
        try {
            return JSON.readValue(json, type);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static <T> T read(String json, TypeReference<T> type) {
        try {
            return JSON.readValue(json, type);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }
}
