package com.pela.listening.application.port.in;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

/** Admin.Accounts.Detail (UC-16, API-76): tên bài nghe của các phiên nghe. */
public interface ListeningSessionTitlesUseCase {

    /** Id không còn hoặc không có tên thì không có khoá. */
    Map<UUID, String> titles(Collection<UUID> ids);
}
