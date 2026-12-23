package com.pela.writing.application.usecase;

import com.pela.writing.application.port.in.WritingSubmissionTitlesUseCase;
import com.pela.writing.application.port.out.WritingSubmissionTitlesPort;
import java.util.Collection;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class WritingSubmissionTitlesService implements WritingSubmissionTitlesUseCase {

    private final WritingSubmissionTitlesPort port;

    public WritingSubmissionTitlesService(WritingSubmissionTitlesPort port) {
        this.port = port;
    }

    @Override
    public Map<UUID, String> titles(Collection<UUID> ids) {
        return ids.isEmpty() ? Map.of() : port.titles(ids);
    }
}
