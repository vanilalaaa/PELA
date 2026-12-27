package com.pela.writing.adapter.out.persistence;

import com.pela.writing.application.port.in.WritingDraftUseCase.DraftView;
import com.pela.writing.application.port.in.WritingDraftUseCase.HistoryItem;
import com.pela.writing.application.port.out.WritingDraftPort;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class JdbcWritingDraftAdapter implements WritingDraftPort {

    private static final String DRAFT = """
            SELECT submission_id, prompt_source, prompt_question_id, rag_cache_id, prompt_text, title, submitted_text,
                   word_count, created_at, coalesce(updated_at, created_at)
            FROM writing_submission
            """;

    private final JdbcTemplate jdbc;

    public JdbcWritingDraftAdapter(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public boolean insert(NewDraft d) {
        return jdbc.update("""
                INSERT INTO writing_submission (submission_id, user_id, prompt_source, prompt_question_id,
                    rag_cache_id, prompt_text, title, excerpt, submitted_text, word_count, grading_status, created_at,
                    updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)
                ON CONFLICT (submission_id) DO NOTHING
                """, d.draftId(), d.userId(), d.promptSource(), d.promptQuestionId(), d.ragCacheId(), d.promptText(),
                d.title(), d.excerpt(), d.text(), d.wordCount(), Timestamp.from(d.at()), Timestamp.from(d.at())) > 0;
    }

    @Override
    public Optional<DraftView> draft(UUID userId, UUID draftId) {
        return jdbc.query(DRAFT + " WHERE submission_id = ? AND user_id = ? AND grading_status = 'draft'",
                this::draftRow, draftId, userId).stream().findFirst();
    }

    @Override
    public Optional<DraftView> lockDraft(UUID userId, UUID draftId) {
        return jdbc.query(DRAFT + " WHERE submission_id = ? AND user_id = ? AND grading_status = 'draft' FOR UPDATE",
                this::draftRow, draftId, userId).stream().findFirst();
    }

    @Override
    public boolean delete(UUID userId, UUID draftId) {
        return jdbc.update("""
                DELETE FROM writing_submission
                WHERE submission_id = ? AND user_id = ? AND grading_status = 'draft'
                """, draftId, userId) > 0;
    }

    @Override
    public boolean updateText(UUID userId, UUID draftId, String title, String excerpt, String text, int wordCount, Instant at) {
        return jdbc.update("""
                UPDATE writing_submission SET title = ?, excerpt = ?, submitted_text = ?, word_count = ?, updated_at = ?
                WHERE submission_id = ? AND user_id = ? AND grading_status = 'draft'
                """, title, excerpt, text, wordCount, Timestamp.from(at), draftId, userId) > 0;
    }

    @Override
    public List<DraftView> drafts(UUID userId) {
        return jdbc.query(DRAFT + " WHERE user_id = ? AND grading_status = 'draft'"
                + " ORDER BY coalesce(updated_at, created_at) DESC", this::draftRow, userId);
    }

    @Override
    public int countDrafts(UUID userId) {
        Integer n = jdbc.queryForObject(
                "SELECT count(*) FROM writing_submission WHERE user_id = ? AND grading_status = 'draft'",
                Integer.class, userId);
        return n == null ? 0 : n;
    }

    @Override
    public List<HistoryItem> submitted(UUID userId, int offset, int limit) {
        return jdbc.query("""
                SELECT submission_id, grading_status, prompt_source, prompt_text, title, excerpt,
                       left(submitted_text, 1000) AS opening, word_count, score, stars_earned, submitted_at, graded_at
                FROM writing_submission WHERE user_id = ? AND grading_status <> 'draft'
                ORDER BY submitted_at DESC, submission_id LIMIT ? OFFSET ?
                """, (rs, i) -> new HistoryItem(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                rs.getString(4), JdbcWritingSubmissionAdapter.title(rs, "opening"), rs.getString("excerpt"),
                rs.getInt("word_count"), (Integer) rs.getObject("score"), (Integer) rs.getObject("stars_earned"),
                instant(rs.getTimestamp("submitted_at")), instant(rs.getTimestamp("graded_at"))), userId, limit, offset);
    }

    @Override
    public long countSubmitted(UUID userId) {
        Long n = jdbc.queryForObject(
                "SELECT count(*) FROM writing_submission WHERE user_id = ? AND grading_status <> 'draft'",
                Long.class, userId);
        return n == null ? 0 : n;
    }

    @Override
    public Optional<String> suggestionStatus(UUID userId, UUID suggestionId) {
        return jdbc.queryForList("SELECT status FROM writing_vocab_suggestion WHERE suggestion_id = ? AND user_id = ?",
                String.class, suggestionId, userId).stream().findFirst();
    }

    @Override
    public boolean dismiss(UUID userId, UUID suggestionId) {
        return jdbc.update("""
                UPDATE writing_vocab_suggestion SET status = 'dismissed'
                WHERE suggestion_id = ? AND user_id = ? AND status = 'suggested'
                """, suggestionId, userId) > 0;
    }

    private DraftView draftRow(ResultSet rs, int i) throws SQLException {
        return new DraftView(rs.getObject(1, UUID.class), rs.getString(2), rs.getObject(3, UUID.class),
                rs.getObject(4, UUID.class), rs.getString(5), rs.getString(6), rs.getString(7),
                rs.getInt(8), rs.getTimestamp(9).toInstant(), rs.getTimestamp(10).toInstant());
    }

    private static Instant instant(Timestamp t) {
        return t == null ? null : t.toInstant();
    }
}
