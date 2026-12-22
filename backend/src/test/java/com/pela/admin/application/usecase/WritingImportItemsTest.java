package com.pela.admin.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;

import com.pela.admin.application.port.out.ContentExtractionPort.ExtractedPrompt;
import com.pela.admin.domain.WritingImportItem;
import com.pela.admin.domain.WritingImportItem.Issue;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Kiểm output trích đề trước khi thành bản xem trước (P15 B1). */
class WritingImportItemsTest {

    private static ExtractedPrompt p(int order, String text, String source) {
        return new ExtractedPrompt(text, "paragraph", "Travel", "A2", 30, 60, "note", source, order);
    }

    @Test
    void ordersSkipsEmptyAndMapsNoteSource() {
        List<Issue> issues = new ArrayList<>();
        List<WritingImportItem> items = WritingImportJobService.toItems(
                List.of(p(2, "Second", "ai_suggested"), p(3, " ", "file"), p(1, " First ", "file")), 50, issues);

        assertThat(items).extracting(WritingImportItem::text).containsExactly("First", "Second");
        assertThat(items).extracting(WritingImportItem::noteSource).containsExactly("file", "ai");
        assertThat(issues).extracting(Issue::code).containsExactly("PROMPT_TEXT_EMPTY");
        assertThat(issues.getFirst().itemIndex()).isNull();
    }

    @Test
    void truncatesToTheConfiguredMaximum() {
        List<ExtractedPrompt> many = new ArrayList<>();
        for (int i = 1; i <= 5; i++) {
            many.add(p(i, "Prompt " + i, "file"));
        }
        List<Issue> issues = new ArrayList<>();

        List<WritingImportItem> items = WritingImportJobService.toItems(many, 3, issues);

        assertThat(items).hasSize(3).extracting(WritingImportItem::text).containsExactly("Prompt 1", "Prompt 2", "Prompt 3");
        assertThat(issues).extracting(Issue::code).containsExactly("TOO_MANY_PROMPTS");
    }

    @Test
    void editedMeansDifferentFromEveryExtractedOriginal() {
        WritingImportItem a = new WritingImportItem("A", "n", "file", 20, 40, "T", "A1", "paragraph", List.of());
        WritingImportItem b = new WritingImportItem("B", "n", "ai", 20, 40, "T", "A1", "email", List.of());
        WritingImportItem changed = new WritingImportItem("B", "n", "ai", 20, 50, "T", "A1", "email", List.of());

        assertThat(b.editedFrom(List.of(a, b))).isFalse();
        assertThat(changed.editedFrom(List.of(a, b))).isTrue();
    }
}
