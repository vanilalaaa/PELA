package com.pela.listening.application.usecase;

import com.pela.listening.application.port.in.ListeningSessionTitlesUseCase;
import com.pela.listening.application.port.out.ListeningSessionTitlesPort;
import java.util.Collection;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class ListeningSessionTitlesService implements ListeningSessionTitlesUseCase {

    private final ListeningSessionTitlesPort port;

    public ListeningSessionTitlesService(ListeningSessionTitlesPort port) {
        this.port = port;
    }

    @Override
    public Map<UUID, String> titles(Collection<UUID> ids) {
        return ids.isEmpty() ? Map.of() : port.titles(ids);
    }
}
