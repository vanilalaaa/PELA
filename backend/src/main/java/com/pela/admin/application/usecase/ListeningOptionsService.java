package com.pela.admin.application.usecase;

import com.pela.admin.application.port.in.ListeningOptionsUseCase;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.writing.application.port.in.WritingPromptAdminUseCase;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class ListeningOptionsService implements ListeningOptionsUseCase {

    static final String VOICES = "ai.tts.voices";
    static final String MAX_SPEAKERS = "listening.max_speakers";
    static final String MAX_CHARS = "listening.max_chars";
    private static final long MB = 1024L * 1024L;

    private final SettingsPort settings;
    private final WritingPromptAdminUseCase writing;

    public ListeningOptionsService(SettingsPort settings, WritingPromptAdminUseCase writing) {
        this.settings = settings;
        this.writing = writing;
    }

    @Override
    public Options options() {
        return new Options(List.of(settings.requiredJson(VOICES, String[].class)), writing.topics(),
                new Limits(settings.requiredInt(MAX_SPEAKERS), settings.requiredInt(MAX_CHARS),
                        settings.requiredInt(ListeningImportJobService.MAX_CSV_MB_SETTING) * MB,
                        settings.requiredInt(AdminUploadService.MAX_FILE_MB) * MB));
    }
}
