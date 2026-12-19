package com.pela.roadmap.application.port.in;

import com.pela.roadmap.application.port.in.RoadmapDrafts.Issue;
import com.pela.roadmap.application.port.in.RoadmapDrafts.Parsed;
import com.pela.roadmap.application.port.in.RoadmapDrafts.TopicDraft;
import java.util.List;
import java.util.UUID;

/** UC-18 Admin.Roadmap.Import: đọc CSV, kiểm bản xem trước, lưu thành Topic nháp. */
public interface RoadmapImportUseCase {

    /** Đọc CSV và kiểm luôn (gồm đối chiếu dữ liệu đã có). */
    Parsed parseCsv(String csv);

    /** Kiểm lại bản xem trước sau khi Admin sửa. */
    List<Issue> validate(List<TopicDraft> topics);

    /** Tạo Topic, Lesson (draft) và từ vựng; người gọi đã kiểm không còn lỗi và mở transaction. Trả topicId. */
    List<UUID> saveDrafts(List<TopicDraft> topics);
}
