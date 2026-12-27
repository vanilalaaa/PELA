package com.pela.writing.application.port.out;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

public interface WritingSubmissionTitlesPort {

    Map<UUID, String> titles(Collection<UUID> ids);
}
