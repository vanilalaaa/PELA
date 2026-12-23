package com.pela.writing.application.port.in;

import java.util.Collection;
import java.util.Map;
import java.util.UUID;

/** Admin.Accounts.Detail (UC-16, API-76): nội dung đề, hoặc tiêu đề learner đặt với bài tự do. Không lấy nội dung bài viết. */
public interface WritingSubmissionTitlesUseCase {

    /** Id không còn hoặc không có tên thì không có khoá. */
    Map<UUID, String> titles(Collection<UUID> ids);
}
