package com.pela.roadmap.adapter.in.web;

import com.fasterxml.jackson.databind.JsonNode;
import com.pela.roadmap.application.port.in.LessonUseCase;
import com.pela.roadmap.application.port.in.LessonUseCase.CompleteCommand;
import com.pela.roadmap.application.port.in.LessonUseCase.CompletedLesson;
import com.pela.roadmap.application.port.in.LessonUseCase.LessonReview;
import com.pela.roadmap.application.port.in.LessonUseCase.StarBand;
import com.pela.roadmap.domain.LessonContent;
import com.pela.roadmap.domain.LessonWord;
import com.pela.roadmap.domain.LessonGrading.Attempt;
import com.pela.shared.adapter.in.web.CurrentUserId;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** UC-06: học Lesson (nội dung tải về để học offline, nộp theo lô). */
@RestController
public class LessonController {

    private final LessonUseCase lessons;

    public LessonController(LessonUseCase lessons) {
        this.lessons = lessons;
    }

    @GetMapping("/v1/lessons/{lessonId}")
    public LessonResponse lesson(@CurrentUserId UUID userId, @PathVariable UUID lessonId) {
        var d = lessons.lesson(userId, lessonId);
        return new LessonResponse(d.lessonId(), d.topicId(), d.topicName(), d.topicOrder(), d.lessonOrder(),
                d.lessonCount(), d.status(), d.bestStars(), d.maxIncorrectAttempts(), d.starBands(),
                d.items().stream().map(ItemDto::of).toList());
    }

    @PutMapping("/v1/lessons/{lessonId}/progress")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void progress(@CurrentUserId UUID userId, @PathVariable UUID lessonId,
            @Valid @RequestBody ProgressRequest request) {
        lessons.saveProgress(userId, lessonId, request.resumeState().toString());
    }

    @PostMapping("/v1/lessons/{lessonId}/complete")
    public CompletedLesson complete(@CurrentUserId UUID userId, @PathVariable UUID lessonId,
            @Valid @RequestBody CompleteRequest request) {
        return lessons.complete(userId, lessonId, new CompleteCommand(request.sessionId(), request.startedAt(),
                request.completedAt(), request.answers().stream()
                        .map(a -> new Attempt(a.questionId(), a.answer(), a.attemptNo())).toList()));
    }

    @GetMapping("/v1/lessons/{lessonId}/review")
    public LessonReview review(@CurrentUserId UUID userId, @PathVariable UUID lessonId) {
        return lessons.review(userId, lessonId);
    }

    public record ProgressRequest(@NotNull JsonNode resumeState) {
    }

    public record AnswerDto(@NotNull UUID questionId, @Size(max = 200) String answer, Instant answeredAt,
            @Min(1) @Max(50) int attemptNo) {
    }

    public record CompleteRequest(@NotNull UUID sessionId, Instant startedAt, Instant completedAt,
            @NotNull @Size(max = 1000) List<@Valid AnswerDto> answers) {
    }

    /** kind = card (thẻ từ mới) hoặc question (kèm correctAnswer để chấm tạm khi offline; server chấm lại). */
    public record ItemDto(String kind, String itemId, VocabDto vocab, QuestionDto question) {

        static ItemDto of(LessonContent.Item item) {
            if (item.card() != null) {
                var w = item.card();
                return new ItemDto("card", w.vocabId().toString(), new VocabDto(w.vocabId(), w.word(), w.meaning(),
                        w.partOfSpeech(), w.ipa(), w.exampleSentence(), w.exampleMeaning(), w.audioUrl(), w.imageUrl()),
                        null);
            }
            var q = item.question();
            return new ItemDto("question", q.questionId().toString(), null, new QuestionDto(q.questionId(), q.vocabId(),
                    q.type(), q.prompt(), q.options(), q.hint(), q.answerLength(), q.correctAnswer(),
                    WordInfo.of(item.word())));
        }
    }

    public record VocabDto(UUID vocabId, String word, String meaning, String partOfSpeech, String ipa,
            String exampleSentence, String exampleMeaning, String audioUrl, String imageUrl) {
    }

    public record QuestionDto(UUID questionId, UUID vocabId, String type, String prompt, List<String> options,
            String hint, Integer answerLength, String correctAnswer, WordInfo wordInfo) {
    }

    /** API-62: dữ liệu từ đang hỏi để app ghép lời giải thích theo mẫu của từng dạng câu (không dùng AI). */
    public record WordInfo(String word, String meaning, String partOfSpeech, String ipa, String exampleSentence,
            String exampleMeaning) {

        static WordInfo of(LessonWord w) {
            return new WordInfo(w.word(), w.meaning(), w.partOfSpeech(), w.ipa(), w.exampleSentence(),
                    w.exampleMeaning());
        }
    }

    public record LessonResponse(UUID lessonId, UUID topicId, String topicName, int topicOrder, int lessonOrder,
            int lessonCount, String status, Integer bestStars, int maxIncorrectAttempts, List<StarBand> starBands,
            List<ItemDto> items) {
    }
}
