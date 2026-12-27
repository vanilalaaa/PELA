package com.pela.challenge.adapter.in.web;

import com.pela.challenge.application.port.in.ChallengeUseCase;
import com.pela.challenge.application.port.in.ChallengeUseCase.Answer;
import com.pela.challenge.application.port.in.ChallengeUseCase.CompletedChallenge;
import com.pela.challenge.application.port.in.ChallengeUseCase.OpenedChallenge;
import com.pela.challenge.domain.ChallengeItem;
import com.pela.challenge.domain.ChallengeSession;
import com.pela.roadmap.application.port.in.VocabularyCatalogUseCase.WordDetail;
import com.pela.shared.adapter.in.web.CurrentUserId;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** UC-08, UC-09: Daily / Weekly Challenge. */
@RestController
public class ChallengeController {

    private final ChallengeUseCase challenges;

    public ChallengeController(ChallengeUseCase challenges) {
        this.challenges = challenges;
    }

    @GetMapping("/v1/challenge/daily")
    public SessionResponse daily(@CurrentUserId UUID userId) {
        return SessionResponse.of(challenges.daily(userId));
    }

    @GetMapping("/v1/challenge/weekly")
    public SessionResponse weekly(@CurrentUserId UUID userId) {
        return SessionResponse.of(challenges.weekly(userId));
    }

    @PostMapping("/v1/challenge/{sessionId}/complete")
    public CompletedChallenge complete(@CurrentUserId UUID userId, @PathVariable UUID sessionId,
            @Valid @RequestBody CompleteRequest request) {
        return challenges.complete(userId, sessionId, request.answers().stream()
                .map(a -> new Answer(a.itemId(), a.answer(), a.answeredAt())).toList());
    }

    public record AnswerDto(@NotNull UUID itemId, @Size(max = 200) String answer, Instant answeredAt) {
    }

    public record CompleteRequest(@NotNull @Size(max = 100) List<@Valid AnswerDto> answers) {
    }

    /** Kèm đáp án và thông tin từ để app báo đúng/sai từng câu (API-59); server vẫn chấm lại khi nộp (BR-23). */
    public record ItemDto(UUID itemId, int position, UUID vocabId, String type, String source, String prompt,
            List<String> options, String hint, Integer answerLength, String audioUrl, String correctAnswer, WordDto word) {

        static ItemDto of(ChallengeItem i, WordDetail detail) {
            var q = i.question();
            // Từ và nghĩa lấy từ bản đã phát (bản dùng để chấm)
            WordDto word = detail == null
                    ? new WordDto(q.word(), q.meaning(), null, null, q.exampleSentence(), null)
                    : new WordDto(q.word(), q.meaning(), detail.ipa(), detail.partOfSpeech(),
                            detail.exampleSentence(), detail.exampleMeaning());
            return new ItemDto(q.questionId(), i.position(), q.vocabId(), q.type(), i.source(), q.prompt(),
                    q.options(), q.hint(), q.answerLength(), q.audioUrl(), q.correctAnswer(), word);
        }
    }

    public record WordDto(String word, String meaning, String ipa, String partOfSpeech, String exampleSentence,
            String exampleMeaning) {
    }

    /** @param reviewWords null khi phiên chưa hoàn thành */
    public record SessionResponse(UUID sessionId, String type, LocalDate challengeDate, String status,
            Integer starsEarned, int maxStars, Integer correctCount, int totalCount, List<ItemDto> items,
            List<ChallengeSession.ReviewWord> reviewWords) {

        static SessionResponse of(OpenedChallenge opened) {
            ChallengeSession s = opened.session();
            return new SessionResponse(s.sessionId(), s.type().db(), s.challengeDate(), s.status(), s.starsEarned(),
                    s.type().maxStars(), s.isCompleted() ? s.correctCount() : null, s.items().size(),
                    s.items().stream().map(i -> ItemDto.of(i, opened.words().get(i.question().vocabId()))).toList(),
                    s.isCompleted() ? ChallengeSession.reviewWords(s.items()) : null);
        }
    }
}
