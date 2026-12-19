package com.pela.writing.application.port.out;

import com.pela.writing.application.port.out.WritingGradedEventPort.WritingGraded;
import java.util.List;

public interface GradedSubmissionHistoryPort {

    /** Bài đã chấm (grading_status = graded, có graded_at, stars_earned), theo graded_at tăng dần. */
    List<WritingGraded> gradedSubmissions();
}
