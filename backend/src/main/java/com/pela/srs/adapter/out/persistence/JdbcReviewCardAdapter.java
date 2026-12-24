package com.pela.srs.adapter.out.persistence;

import com.pela.srs.application.port.in.GetDueReviewCardsUseCase.DueCard;
import com.pela.srs.application.port.out.ReviewCardPort;
import com.pela.srs.domain.CardStatus;
import com.pela.srs.domain.Sm2State;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class JdbcReviewCardAdapter implements ReviewCardPort {

    private final JdbcTemplate jdbc;
    private final NamedParameterJdbcTemplate named;
    private final TransactionTemplate tx;

    @Override
    public List<UUID> poolVocabIds(UUID userId) {
        return jdbc.queryForList("SELECT vocab_id FROM review_card WHERE user_id = ? AND in_pool ORDER BY vocab_id",
                UUID.class, userId);
    }

    @Override
    public List<UUID> cardVocabIds(UUID userId, String sinceXid) {
        return jdbc.queryForList("""
                SELECT vocab_id FROM review_card
                WHERE user_id = ? AND (CAST(? AS text) IS NULL OR sync_xid >= CAST(CAST(? AS text) AS xid8))
                """, UUID.class, userId, sinceXid, sinceXid);
    }

    @Override
    public void incrementErrorCounts(UUID userId, Collection<UUID> vocabIds) {
        jdbc.batchUpdate("""
                INSERT INTO review_card (user_id, vocab_id, error_count, in_pool) VALUES (?, ?, 1, false)
                ON CONFLICT (user_id, vocab_id) DO UPDATE SET error_count = review_card.error_count + 1
                """, vocabIds.stream().map(vocabId -> new Object[] {
                        userId, vocabId})
                        .toList());
    }

    public JdbcReviewCardAdapter(JdbcTemplate jdbc, NamedParameterJdbcTemplate named, TransactionTemplate tx) {
        this.jdbc = jdbc;
        this.named = named;
        this.tx = tx;
    }

    @Override
    public Set<String> wordsInPool(UUID userId, Collection<String> lowercaseWords) {
        return new HashSet<>(named.queryForList("""
                SELECT DISTINCT lower(v.word) FROM review_card rc
                JOIN vocabulary v ON v.vocab_id = rc.vocab_id
                WHERE rc.user_id = :user AND rc.in_pool AND lower(v.word) IN (:words)
                """, new MapSqlParameterSource("user", userId).addValue("words", lowercaseWords), String.class));
    }

    @Override
    public UUID upsertForWritingReview(UUID userId, UUID vocabId, LocalDate today, double defaultEf) {
        // Thẻ mới: origin = writing, vào pool ngay. Thẻ đã có: đưa vào pool và kéo ngày ôn về hôm nay nếu đang xa hơn
        // (thẻ đã quá hạn giữ ngày cũ để vẫn xếp theo số ngày quá hạn).
        return jdbc.queryForObject("""
                INSERT INTO review_card (user_id, vocab_id, easiness_factor, next_review_date, status, origin, in_pool)
                VALUES (?, ?, ?, ?, 'new', 'writing', true)
                ON CONFLICT (user_id, vocab_id) DO UPDATE
                SET in_pool = true,
                    next_review_date = LEAST(review_card.next_review_date, EXCLUDED.next_review_date)
                RETURNING card_id
                """, UUID.class, userId, vocabId, defaultEf, Date.valueOf(today));
    }

    @Override
    public Map<UUID, Card> lockPoolCards(UUID userId, Collection<UUID> vocabIds) {
        Map<UUID, Card> result = new HashMap<>();
        if (vocabIds.isEmpty()) {
            return result;
        }
        named.query("""
                SELECT card_id, vocab_id, easiness_factor, repetition_count, interval_days,
                       consecutive_incorrect_count, needs_reinforcement, error_count, status
                FROM review_card
                WHERE user_id = :user AND in_pool AND vocab_id IN (:vocabs)
                ORDER BY card_id
                FOR UPDATE
                """, new MapSqlParameterSource("user", userId).addValue("vocabs", vocabIds), rs -> {
            UUID vocabId = rs.getObject("vocab_id", UUID.class);
            result.put(vocabId, new Card(rs.getObject("card_id", UUID.class), vocabId,
                    new Sm2State(rs.getBigDecimal("easiness_factor").doubleValue(), rs.getInt("repetition_count"),
                            rs.getInt("interval_days"), rs.getInt("consecutive_incorrect_count"),
                            rs.getBoolean("needs_reinforcement"), rs.getInt("error_count")),
                    CardStatus.parse(rs.getString("status"))));
        });
        return result;
    }

    @Override
    public void saveReviews(List<ReviewUpdate> updates) {
        jdbc.batchUpdate("""
                UPDATE review_card
                SET easiness_factor = ?, repetition_count = ?, interval_days = ?, consecutive_incorrect_count = ?,
                    needs_reinforcement = ?, error_count = ?, status = ?, next_review_date = ?,
                    last_reviewed_at = GREATEST(last_reviewed_at, ?)
                WHERE card_id = ?
                """, updates.stream().map(u -> new Object[] {
                        u.state().easinessFactor(), u.state().repetitionCount(), u.state().intervalDays(),
                        u.state().consecutiveIncorrectCount(), u.state().needsReinforcement(),
                        u.state().errorCount(), u.status().dbValue(), Date.valueOf(u.nextReviewDate()),
                        Timestamp.from(u.reviewedAt()), u.cardId()})
                        .toList());
    }

    @Override
    public int countLearned(UUID userId) {
        Integer n = jdbc.queryForObject(
                "SELECT count(*) FROM review_card WHERE user_id = ? AND status IN ('review', 'mastered')",
                Integer.class, userId);
        return n == null ? 0 : n;
    }

    @Override
    public long countDue(UUID userId, LocalDate today) {
        Long n = jdbc.queryForObject(
                "SELECT count(*) FROM review_card WHERE user_id = ? AND in_pool AND next_review_date <= ?",
                Long.class, userId, Date.valueOf(today));
        return n == null ? 0 : n;
    }

    @Override
    public List<DueCard> findDue(UUID userId, LocalDate today, int weakErrorCount, int offset, int limit) {
        // SM2.DueList.Order: needs_reinforcement (BR-26) → yếu (BR-6) → số ngày quá hạn giảm dần; card_id cho phân trang ổn định.
        return jdbc.query("""
                SELECT * FROM (
                    SELECT rc.card_id, rc.vocab_id, v.word, v.meaning, rc.easiness_factor, rc.interval_days,
                           rc.repetition_count, rc.next_review_date, (?::date - rc.next_review_date) AS days_overdue,
                           rc.needs_reinforcement, rc.status, rc.origin,
                           (rc.consecutive_incorrect_count > 0
                               OR (rc.last_reviewed_at IS NULL AND rc.error_count >= ?)) AS weak
                    FROM review_card rc
                    JOIN vocabulary v ON v.vocab_id = rc.vocab_id
                    WHERE rc.user_id = ? AND rc.in_pool AND rc.next_review_date <= ?
                ) d
                ORDER BY needs_reinforcement DESC, weak DESC, days_overdue DESC, card_id
                LIMIT ? OFFSET ?
                """, (rs, i) -> new DueCard(rs.getObject("card_id", UUID.class), rs.getObject("vocab_id", UUID.class),
                        rs.getString("word"), rs.getString("meaning"), rs.getBigDecimal("easiness_factor").doubleValue(),
                        rs.getInt("interval_days"), rs.getInt("repetition_count"),
                        rs.getDate("next_review_date").toLocalDate(), rs.getInt("days_overdue"),
                        rs.getBoolean("needs_reinforcement"), rs.getBoolean("weak"), rs.getString("status"),
                        rs.getString("origin")),
                Date.valueOf(today), weakErrorCount, userId, Date.valueOf(today), limit, offset);
    }

    @Override
    public GraduationCounts graduate(UUID userId, Collection<UUID> vocabIds, LocalDate today, double defaultEf,
            double weakEf, int weakErrorCount) {
        MapSqlParameterSource p = new MapSqlParameterSource("user", userId)
                .addValue("vocabs", new ArrayList<>(vocabIds))
                .addValue("today", Date.valueOf(today))
                .addValue("defaultEf", defaultEf)
                .addValue("weakEf", weakEf)
                .addValue("weakErrors", weakErrorCount);
        return tx.execute(status -> {
            Integer already = named.queryForObject("""
                    SELECT count(*) FROM review_card WHERE user_id = :user AND in_pool AND vocab_id IN (:vocabs)
                    """, p, Integer.class);
            // Thẻ có sẵn (error_count tích luỹ ở Lesson Practice / Final Test, chưa ở pool) → vào pool, EF theo AS-13.
            List<Boolean> promoted = named.queryForList("""
                    UPDATE review_card
                    SET in_pool = true, next_review_date = :today,
                        easiness_factor = CASE WHEN error_count >= :weakErrors THEN :weakEf ELSE :defaultEf END
                    WHERE user_id = :user AND NOT in_pool AND vocab_id IN (:vocabs)
                    RETURNING error_count >= :weakErrors
                    """, p, Boolean.class);
            int inserted = named.update("""
                    INSERT INTO review_card (user_id, vocab_id, easiness_factor, next_review_date, status, origin, in_pool)
                    SELECT :user, v.vocab_id, :defaultEf, :today, 'new', 'topic', true
                    FROM vocabulary v WHERE v.vocab_id IN (:vocabs)
                    ON CONFLICT (user_id, vocab_id) DO NOTHING
                    """, p);
            int weak = (int) promoted.stream().filter(Boolean::booleanValue).count();
            return new GraduationCounts(promoted.size() + inserted, weak, already == null ? 0 : already);
        });
    }
}
