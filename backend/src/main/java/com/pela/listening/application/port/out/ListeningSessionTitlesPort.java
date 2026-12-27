package com.pela.listening.application.port.out;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

public interface ListeningSessionTitlesPort {

    Map<UUID, String> titles(Collection<UUID> ids);
}
