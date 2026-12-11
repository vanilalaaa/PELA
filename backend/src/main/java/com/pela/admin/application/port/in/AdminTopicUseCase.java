package com.pela.admin.application.port.in;

import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicDetail;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicEdit;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicFilter;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicPage;
import java.util.UUID;

/**
 * UC-18: Topic ở màn Lộ trình. Sửa / phát hành ghi nhật ký (BR-35); phát hành gửi thông báo new_content cho learner
 * cùng trình độ (Admin.Roadmap.Publish).
 */
public interface AdminTopicUseCase {

    TopicPage list(TopicFilter filter);

    TopicDetail detail(UUID topicId);

    TopicDetail update(UUID adminId, UUID topicId, TopicEdit edit);

    /** K24: xoá hẳn Topic nháp, ghi nhật ký topic.delete. */
    void deleteDraft(UUID adminId, UUID topicId);

    /** @return chi tiết sau phát hành và số learner được thông báo */
    PublishResult publish(UUID adminId, UUID topicId);

    record PublishResult(TopicDetail topic, int notifiedLearners) {
    }
}
