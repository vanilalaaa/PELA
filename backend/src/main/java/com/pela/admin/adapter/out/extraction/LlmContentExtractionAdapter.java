package com.pela.admin.adapter.out.extraction;

import com.pela.admin.application.port.out.ContentExtractionPort;
import com.pela.admin.domain.WritingSourceFile;
import com.pela.shared.application.port.out.LlmPort;
import com.pela.shared.application.port.out.LlmPort.Attachment;
import com.pela.shared.application.port.out.SettingsPort;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Trích đề Writing qua {@link LlmPort} với prompt_template writing_extraction:
 * <ul>
 * <li>PDF: gửi dạng inline data.</li>
 * <li>TXT: chuỗi UTF-8 đã bỏ BOM.</li>
 * <li>DOCX: chữ tách bằng JDK ({@link DocxText}).</li>
 * </ul>
 * Timeout đọc từ {@code ai.extraction_timeout_ms}.
 */
@Component
public class LlmContentExtractionAdapter implements ContentExtractionPort {

    static final String TEMPLATE = "writing_extraction";
    static final String TIMEOUT_SETTING = "ai.extraction_timeout_ms";

    private final LlmPort llm;
    private final SettingsPort settings;

    public LlmContentExtractionAdapter(LlmPort llm, SettingsPort settings) {
        this.llm = llm;
        this.settings = settings;
    }

    @Override
    public List<ExtractedPrompt> extract(ExtractionRequest request) {
        Map<String, String> vars = new HashMap<>();
        vars.put("topics", request.topics().isEmpty() ? "(no list: use the topic stated in the document)"
                : String.join(", ", request.topics()));
        vars.put("max_prompts", String.valueOf(request.maxPrompts()));
        List<Attachment> attachments = List.of();
        switch (request.format()) {
            case PDF -> {
                vars.put("source_format", "PDF, attached");
                vars.put("document_text", "(see the attached PDF)");
                attachments = List.of(new Attachment(WritingSourceFile.Format.PDF.mimeType(), request.content()));
            }
            case DOCX -> {
                vars.put("source_format", "text extracted from a .docx file, one paragraph per line");
                vars.put("document_text", nonEmpty(DocxText.extract(request.content())));
            }
            case TXT -> {
                vars.put("source_format", "plain text");
                vars.put("document_text", nonEmpty(WritingSourceFile.utf8Text(request.content())
                        .orElseThrow(() -> new UnreadableFileException("File is not valid UTF-8", null))));
            }
            default -> throw new UnreadableFileException("Unsupported format " + request.format(), null);
        }
        Duration timeout = Duration.ofMillis(settings.requiredInt(TIMEOUT_SETTING));
        ExtractionResponse response = llm.generateJson(TEMPLATE, vars, attachments, ExtractionResponse.class, timeout)
                .value();
        return response.prompts().stream()
                .map(p -> new ExtractedPrompt(p.promptText(), p.taskType(), p.topic(), p.cefrLevel(), p.minWords(),
                        p.maxWords(), p.scoringNote(), p.scoringNoteSource(), p.order()))
                .toList();
    }

    private static String nonEmpty(String text) {
        if (text == null || text.isBlank()) {
            throw new UnreadableFileException("File has no text", null);
        }
        return text;
    }
}
