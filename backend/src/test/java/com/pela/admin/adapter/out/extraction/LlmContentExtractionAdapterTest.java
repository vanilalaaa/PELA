package com.pela.admin.adapter.out.extraction;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pela.admin.application.port.out.ContentExtractionPort.ExtractedPrompt;
import com.pela.admin.application.port.out.ContentExtractionPort.ExtractionRequest;
import com.pela.admin.application.port.out.ContentExtractionPort.UnreadableFileException;
import com.pela.admin.domain.WritingSourceFile.Format;
import com.pela.shared.application.port.out.LlmPort;
import com.pela.shared.application.port.out.SettingsPort;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class LlmContentExtractionAdapterTest {

    record Call(String template, Map<String, String> vars, List<LlmPort.Attachment> attachments, Duration timeout) {
    }

    private final List<Call> calls = new ArrayList<>();
    private final SettingsPort settings = key -> Optional.ofNullable(Map.of("ai.extraction_timeout_ms", "120000").get(key));
    private final LlmPort llm = new LlmPort() {
        @Override
        public <T> LlmResult<T> generateJson(String templateName, Map<String, String> vars, Class<T> type, Duration t) {
            return generateJson(templateName, vars, List.of(), type, t);
        }

        @Override
        @SuppressWarnings("unchecked")
        public <T> LlmResult<T> generateJson(String templateName, Map<String, String> vars, List<Attachment> attachments,
                Class<T> type, Duration timeout) {
            calls.add(new Call(templateName, vars, attachments, timeout));
            return new LlmResult<>((T) new ExtractionResponse(List.of(new ExtractionResponse.Item("Describe your home.",
                    "paragraph", "Daily Life", "A1", 20, 40, "Names two rooms.", "file", 1))), 1, "gemini-test");
        }
    };
    private final LlmContentExtractionAdapter adapter = new LlmContentExtractionAdapter(llm, settings);

    @Test
    void pdfGoesAsInlineDataWithTheConfiguredTimeout() {
        byte[] pdf = "%PDF-1.7".getBytes(StandardCharsets.US_ASCII);

        List<ExtractedPrompt> prompts = adapter.extract(new ExtractionRequest(pdf, Format.PDF, List.of("Daily Life", "Travel"), 50));

        assertThat(prompts).extracting(ExtractedPrompt::promptText).containsExactly("Describe your home.");
        Call call = calls.getFirst();
        assertThat(call.template()).isEqualTo("writing_extraction");
        assertThat(call.attachments()).singleElement().satisfies(a -> assertThat(a.mimeType()).isEqualTo("application/pdf"));
        assertThat(call.vars()).containsEntry("topics", "Daily Life, Travel").containsEntry("max_prompts", "50")
                .containsEntry("source_format", "pdf").containsEntry("document_text", "");
        assertThat(call.timeout()).isEqualTo(Duration.ofMinutes(2));
    }

    @Test
    void txtIsSentAsTextWithoutBom() {
        byte[] txt = ("\uFEFF" + "1. Describe your home.").getBytes(StandardCharsets.UTF_8);

        adapter.extract(new ExtractionRequest(txt, Format.TXT, List.of(), 10));

        assertThat(calls.getFirst().vars().get("document_text")).isEqualTo("1. Describe your home.");
        assertThat(calls.getFirst().vars()).containsEntry("source_format", "txt").containsEntry("topics", "");
        assertThat(calls.getFirst().attachments()).isEmpty();
    }

    @Test
    void emptyDocumentIsUnreadableWithoutCallingTheModel() {
        assertThatThrownBy(() -> adapter.extract(new ExtractionRequest("   ".getBytes(StandardCharsets.UTF_8), Format.TXT,
                List.of(), 10))).isInstanceOf(UnreadableFileException.class);
        assertThat(calls).isEmpty();
    }
}
