package com.pela.admin.application.usecase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pela.admin.application.port.in.AdminActivityLogUseCase;
import com.pela.admin.application.port.in.AdminActivityLogUseCase.LogPage;
import com.pela.admin.application.port.in.AdminDashboardUseCase.Point;
import com.pela.admin.application.port.in.AdminUploadUseCase.UploadRequest;
import com.pela.admin.application.port.in.AdminUserManagementUseCase.LearnerQuery;
import com.pela.admin.application.port.in.ImportJobAdminUseCase.JobQuery;
import com.pela.admin.application.port.in.ListeningImportJobUseCase;
import com.pela.admin.application.port.in.RoadmapImportJobUseCase;
import com.pela.admin.application.port.in.WritingImportJobUseCase;
import com.pela.admin.application.port.out.AdminActionLogPort;
import com.pela.admin.application.port.out.ImportJobPort;
import com.pela.admin.application.port.out.ImportJobPort.StoredJob;
import com.pela.admin.application.port.out.ImportTriggerPort;
import com.pela.gamification.application.port.in.LearnerStatsUseCase;
import com.pela.gamification.application.port.in.LearnerStatsUseCase.Stats;
import com.pela.identity.application.port.in.AccountUseCase;
import com.pela.identity.application.port.in.GetPublicProfilesUseCase;
import com.pela.identity.application.port.in.GetPublicProfilesUseCase.PublicProfile;
import com.pela.identity.application.port.in.UserAdministrationUseCase;
import com.pela.identity.application.port.in.UserAdministrationUseCase.BulkResult;
import com.pela.identity.application.port.in.UserAdministrationUseCase.LearnerCounts;
import com.pela.identity.application.port.in.UserAdministrationUseCase.StatusChange;
import com.pela.identity.application.port.in.UserAdministrationUseCase.UserPage;
import com.pela.identity.application.port.in.UserAdministrationUseCase.UserRow;
import com.pela.identity.application.port.in.UserDirectoryUseCase;
import com.pela.notification.application.port.in.NotifyUseCase;
import com.pela.notification.domain.NotificationType;
import com.pela.platform.application.port.in.AppFeedbackAdminUseCase;
import com.pela.platform.application.port.out.AppFeedbackPort.RatingSummary;
import com.pela.roadmap.application.port.in.LessonCompletionStatsUseCase;
import com.pela.roadmap.application.port.in.TopicAdminUseCase;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.LessonView;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicDetail;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicEdit;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.TopicRow;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.WordEdit;
import com.pela.roadmap.application.port.in.TopicAdminUseCase.WordView;
import com.pela.shared.application.port.out.AdminAuditPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.gamification.application.port.in.LearnerStatsUseCase.ActivityItem;
import com.pela.listening.application.port.in.ListeningSessionTitlesUseCase;
import com.pela.roadmap.application.port.in.LearnerActivityUseCase;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ValidationFailedException;
import com.pela.social.application.port.in.UserReportAdminUseCase;
import com.pela.support.MutableClock;
import com.pela.writing.application.port.in.WritingSubmissionTitlesUseCase;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

/** Use case của module admin với port giả: kiểm đầu vào, ghi nhật ký (BR-35), gọi đúng module khác. */
class AdminServicesTest {

    private static final Instant NOW = Instant.parse("2026-12-22T03:00:00Z");
    private static final UUID ADMIN = UUID.randomUUID();

    private final MutableClock clock = new MutableClock(NOW);
    private final SettingsPort settings = mock(SettingsPort.class);
    private final AdminAuditPort audit = mock(AdminAuditPort.class);
    private final TransactionPort tx = new TransactionPort() {
        @Override
        public <T> T inTransaction(Supplier<T> work) {
            return work.get();
        }
    };

    @BeforeEach
    void setUp() {
        when(settings.requiredString("admin.dashboard_timezone")).thenReturn("Asia/Ho_Chi_Minh");
        when(settings.requiredInt("import.max_file_mb")).thenReturn(10);
        when(settings.requiredInt("admin.suspend_max_days")).thenReturn(365);
    }

    private static UserRow user(UUID id, String role, String name) {
        return new UserRow(id, name, "x@example.test", "u", null, role, "active", "A1", NOW, null, null, null, null);
    }

    @Nested
    class Users {
        final UserAdministrationUseCase users = mock(UserAdministrationUseCase.class);
        final AccountUseCase accounts = mock(AccountUseCase.class);
        final LearnerStatsUseCase stats = mock(LearnerStatsUseCase.class);
        final AdminActivityLogUseCase activity = mock(AdminActivityLogUseCase.class);
        final LearnerActivityUseCase roadmap = mock(LearnerActivityUseCase.class);
        final ListeningSessionTitlesUseCase listening = mock(ListeningSessionTitlesUseCase.class);
        final WritingSubmissionTitlesUseCase writing = mock(WritingSubmissionTitlesUseCase.class);
        final AdminUserManagementService service = new AdminUserManagementService(users, accounts, stats,
                mock(UserReportAdminUseCase.class), roadmap, listening, writing, activity, audit, tx, settings, clock);
        final UUID learner = UUID.randomUUID();

        @Test
        void suspendChecksDaysAndAuditsEveryChangedAccount() {
            Instant until = NOW.plus(Duration.ofDays(7));
            UUID other = UUID.randomUUID();
            when(users.suspend(List.of(learner, other), until, "spam")).thenReturn(new BulkResult(
                    List.of(new StatusChange(learner, "active", "suspended", until, "spam", null, "done")),
                    List.of(new UserAdministrationUseCase.Skipped(other, "ALREADY_SUSPENDED"))));
            assertThat(service.suspend(ADMIN, List.of(learner, other), 7, "spam").skipped()).hasSize(1);
            verify(audit).record(ADMIN, "user.suspend", "user", learner.toString(), Map.of("before",
                    Map.of("status", "active"), "after", Map.of("status", "suspended", "suspendedUntil",
                            until.toString(), "reason", "spam")));
            verify(audit, times(1)).record(any(), anyString(), anyString(), anyString(), any());
            for (int days : new int[] {0, 366}) {
                assertThatThrownBy(() -> service.suspend(ADMIN, List.of(learner), days, "x"))
                        .isInstanceOf(ValidationFailedException.class);
            }
        }

        @Test
        void permanentSuspendUnsuspendAndDelete() {
            when(users.suspend(any(), isNull(), any())).thenReturn(new BulkResult(List.of(), List.of()));
            service.suspend(ADMIN, List.of(learner), null, "x");
            verify(users).suspend(List.of(learner), null, "x");
            when(users.unsuspend(List.of(learner))).thenReturn(new BulkResult(List.of(
                    new StatusChange(learner, "suspended", "active", null, null, null, "done")), List.of()));
            service.unsuspend(ADMIN, List.of(learner));
            verify(audit).record(eq(ADMIN), eq("user.unsuspend"), eq("user"), eq(learner.toString()), any());
            Instant due = NOW.plus(Duration.ofDays(30));
            when(users.deleteByAdmin(learner)).thenReturn(new StatusChange(learner, "active", "pending_deletion", null,
                    null, due, "done"));
            service.delete(ADMIN, learner);
            verify(audit).record(ADMIN, "user.delete", "user", learner.toString(), Map.of("before",
                    Map.of("status", "active"), "after", Map.of("status", "pending_deletion", "deletionScheduledAt",
                            due.toString())));
        }

        @Test
        void listAndDetailCombineStats() {
            when(users.searchLearners(any())).thenReturn(new UserPage(List.of(user(learner, "learner", "Hà")), 1, 20, 1));
            when(stats.lessonsCompleted(anyCollection())).thenReturn(Map.of(learner, 4));
            when(users.deletionGraceDays()).thenReturn(30);
            when(users.learnerStatusCounts()).thenReturn(Map.of("active", 1L));
            var query = new LearnerQuery(null, null, null, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 22),
                    "createdAt:desc", true, 1, 20);
            var page = service.learners(query);
            assertThat(page.items().getFirst().lessonsCompleted()).isEqualTo(4);
            assertThat(page.counts()).containsEntry("active", 1L);
            assertThat(page.deletionGraceDays()).isEqualTo(30);

            when(users.find(learner)).thenReturn(Optional.of(user(learner, "learner", "Hà")));
            when(stats.stats(learner)).thenReturn(new Stats(10, 2, 4, 30, 1));
            when(stats.allTimeRank(learner)).thenReturn(OptionalInt.of(3), OptionalInt.empty());
            assertThat(service.learner(learner).allTimeRank()).isEqualTo(3);
            assertThat(service.learner(learner).allTimeRank()).isNull();
            // Hồ sơ admin không xem được qua đường learner và ngược lại
            when(users.find(ADMIN)).thenReturn(Optional.of(user(ADMIN, "admin", "An")));
            assertThatThrownBy(() -> service.learner(ADMIN)).isInstanceOf(NotFoundException.class);
            assertThatThrownBy(() -> service.admin(learner)).isInstanceOf(NotFoundException.class);
            when(activity.list(ADMIN, null, null, null, 1, 20)).thenReturn(new LogPage(List.of(), 1, 20, 0));
            assertThat(service.admin(ADMIN).admin().fullName()).isEqualTo("An");
        }

        @Test
        void activityMergesFinalTestsNewestFirstAndStopsAtTwenty() {
            when(users.find(learner)).thenReturn(Optional.of(user(learner, "learner", "Hà")));
            when(stats.stats(learner)).thenReturn(new Stats(0, 0, 0, 0, 0));
            when(stats.allTimeRank(learner)).thenReturn(OptionalInt.empty());
            UUID known = UUID.randomUUID();
            UUID gone = UUID.randomUUID();
            List<ActivityItem> events = new java.util.ArrayList<>(List.of(
                    new ActivityItem("lesson", known, 5, NOW), new ActivityItem("lesson", gone, 1, NOW.minusSeconds(20)),
                    new ActivityItem("daily", UUID.randomUUID(), 3, NOW.minusSeconds(30))));
            for (int i = 0; i < 17; i++) {
                events.add(new ActivityItem("weekly", UUID.randomUUID(), 1, NOW.minusSeconds(100 + i)));
            }
            when(stats.recentActivity(learner, 20)).thenReturn(events);
            when(roadmap.lessons(List.of(known, gone))).thenReturn(Map.of(known,
                    new LearnerActivityUseCase.LessonRef("Pets", 2)));
            when(roadmap.recentFinalTests(learner, 20)).thenReturn(List.of(new LearnerActivityUseCase.FinalTestResult(
                    UUID.randomUUID(), "Pets", false, NOW.minusSeconds(10))));
            var items = service.learner(learner).activity();
            assertThat(items).hasSize(20);
            assertThat(items.subList(0, 4)).extracting(a -> a.source() + "|" + a.title() + "|" + a.lessonOrder() + "|"
                    + a.passed() + "|" + a.stars()).containsExactly("lesson|Pets|2|null|5",
                    "final_test|Pets|null|false|0", "lesson|null|null|null|1", "daily|null|null|null|3");
        }

        @Test
        void ownNameIsAuditedOnlyWhenItChanges() {
            assertThatThrownBy(() -> service.updateMe(ADMIN, null)).isInstanceOf(ValidationFailedException.class);
            when(users.find(ADMIN)).thenReturn(Optional.of(user(ADMIN, "admin", "An")));
            var view = mock(AccountUseCase.AccountView.class);
            when(view.fullName()).thenReturn("An", "Bình");
            when(accounts.updateProfile(eq(ADMIN), anyString(), isNull())).thenReturn(view);
            service.updateMe(ADMIN, "An");
            verify(audit, never()).record(any(), anyString(), anyString(), anyString(), any());
        }
    }

    @Nested
    class Topics {
        final TopicAdminUseCase topics = mock(TopicAdminUseCase.class);
        final UserDirectoryUseCase directory = mock(UserDirectoryUseCase.class);
        final NotifyUseCase notify = mock(NotifyUseCase.class);
        final AdminTopicService service = new AdminTopicService(topics, directory, notify, audit, tx, clock);
        final UUID topicId = UUID.randomUUID();
        final UUID vocab = UUID.randomUUID();

        TopicDetail topic(String name) {
            return new TopicDetail(new TopicRow(topicId, "A1", name, 1, "draft", 1, 1, NOW, NOW), List.of(new LessonView(
                    UUID.randomUUID(), 1, "draft", List.of(new WordView(vocab, "cat", "noun", null, "mèo", null, null,
                            null, null)))));
        }

        @Test
        void publishNotifiesEveryLearnerOfTheLevelInBatches() {
            when(topics.publish(topicId, NOW)).thenReturn(topic("Pets"));
            List<UUID> first = Stream.generate(UUID::randomUUID).limit(AdminTopicService.NOTIFY_BATCH).toList();
            UUID last = UUID.randomUUID();
            when(directory.activeLearnersAtLevel("A1", null, AdminTopicService.NOTIFY_BATCH)).thenReturn(first);
            when(directory.activeLearnersAtLevel("A1", first.getLast(), AdminTopicService.NOTIFY_BATCH))
                    .thenReturn(List.of(last));
            when(notify.notify(any(), eq(NotificationType.NEW_CONTENT), any(), eq("new_content:topic:" + topicId)))
                    .thenReturn(true);
            // Một người lỗi hoặc đã nhận rồi không chặn người sau
            when(notify.notify(eq(first.get(0)), any(), any(), anyString())).thenThrow(new IllegalStateException("x"));
            when(notify.notify(eq(first.get(1)), any(), any(), anyString())).thenReturn(false);
            assertThat(service.publish(ADMIN, topicId).notifiedLearners()).isEqualTo(first.size() - 1);
            verify(notify).notify(eq(last), any(), any(), anyString());
            verify(audit).record(eq(ADMIN), eq("topic.publish"), eq("topic"), eq(topicId.toString()), any());
        }

        @Test
        void editsAndDraftDeletionAreAudited() {
            when(topics.detail(topicId)).thenReturn(topic("Pets"));
            TopicEdit edit = new TopicEdit("Animals", List.of(new WordEdit(vocab, "cat", "noun", null, "con mèo", null,
                    null, null, null)));
            when(topics.update(topicId, edit, NOW)).thenReturn(topic("Animals"));
            assertThat(service.update(ADMIN, topicId, edit).topic().name()).isEqualTo("Animals");
            var detail = org.mockito.ArgumentCaptor.forClass(Object.class);
            verify(audit).record(eq(ADMIN), eq("topic.update"), eq("topic"), eq(topicId.toString()), detail.capture());
            assertThat(detail.getValue().toString()).contains("Pets", "Animals", vocab.toString());

            when(topics.deleteDraft(topicId)).thenReturn(topic("Pets"));
            service.deleteDraft(ADMIN, topicId);
            verify(audit).record(ADMIN, "topic.delete", "topic", topicId.toString(),
                    Map.of("name", "Pets", "cefrLevel", "A1", "words", 1));
        }
    }

    @Nested
    class Uploads {
        final StoragePort storage = mock(StoragePort.class);
        final IdGeneratorPort ids = mock(IdGeneratorPort.class);
        final AdminUploadService service = new AdminUploadService(storage, settings, ids, clock);
        final UUID id = UUID.randomUUID();
        final UUID topic = UUID.randomUUID();

        @BeforeEach
        void setUp() {
            when(ids.newId()).thenReturn(id);
        }

        @Test
        void imagesGoToThePublicBucketAndFilesToThePrivateOne() {
            var image = service.sign(ADMIN, new UploadRequest("image", topic, "a.jpeg", "image/jpeg", 10));
            assertThat(image.bucket()).isEqualTo(StoragePort.VOCABULARY_MEDIA_BUCKET);
            assertThat(image.path()).isEqualTo(topic + "/" + id + ".jpg");
            var file = service.sign(ADMIN, new UploadRequest("writing_file", null, "../../đề thi.pdf", "application/pdf", 10));
            assertThat(file.bucket()).isEqualTo(StoragePort.IMPORTS_BUCKET);
            assertThat(file.path()).startsWith("uploads/writing_file/" + ADMIN + "/" + id + "-").endsWith("thi.pdf")
                    .doesNotContain("..");
            assertThat(file.publicUrl()).isNull();
            assertThat(file.expiresAt()).isEqualTo(NOW.plus(Duration.ofHours(2)));
        }

        @Test
        void badRequestsAreRejected() {
            long tooBig = 10L * 1024 * 1024 + 1;
            for (UploadRequest bad : List.of(new UploadRequest(null, topic, "a", "image/png", 1),
                    new UploadRequest("image", null, "a", "image/png", 1),
                    new UploadRequest("image", topic, "a", "image/gif", 1),
                    new UploadRequest("image", topic, "a", "image/png", 0),
                    new UploadRequest("image", topic, "a", "image/png", tooBig),
                    new UploadRequest("writing_file", null, "de.DOC", "application/pdf", 1),
                    new UploadRequest("writing_file", null, "de.txt", "application/msword", 1))) {
                assertThatThrownBy(() -> service.sign(ADMIN, bad)).as(bad.toString())
                        .isInstanceOf(ValidationFailedException.class);
            }
        }

        @Test
        void fileNamesAreSanitised() {
            assertThat(AdminUploadService.safeName(null)).isEqualTo("file");
            assertThat(AdminUploadService.safeName("..")).isEqualTo("file");
            assertThat(AdminUploadService.safeName("C:\\x\\a b.pdf")).isEqualTo("a_b.pdf");
            assertThat(AdminUploadService.safeName("a".repeat(150) + ".pdf")).hasSize(100).endsWith(".pdf");
        }
    }

    @Nested
    class Imports {
        final ImportJobPort jobs = mock(ImportJobPort.class);
        final ImportTriggerPort trigger = mock(ImportTriggerPort.class);
        final StoragePort storage = mock(StoragePort.class);
        final ImportJobAdminService service = new ImportJobAdminService(jobs, trigger, audit, tx, clock,
                new ImportFileCleaner(storage));
        final UUID job = UUID.randomUUID();

        void stored(String kind, String status) {
            when(jobs.find(job)).thenReturn(Optional.of(new StoredJob(job, kind, status, null, 1, null, ADMIN, NOW, null,
                    List.of(), List.of())));
        }

        @Test
        void reprocessQueuesAgainAndDropsOldDrafts() {
            stored("listening_csv", "failed");
            when(jobs.requeue(job)).thenReturn(true);
            service.reprocess(ADMIN, job);
            verify(storage).list(StoragePort.IMPORTS_BUCKET, "jobs/" + job);
            verify(trigger).processSoon(job);
            verify(audit).record(eq(ADMIN), eq("import.reprocess"), eq("import_job"), eq(job.toString()), any());
        }

        @Test
        void reprocessAndCancelExplainWhyTheyAreRefused() {
            stored("listening_csv", "failed");
            when(jobs.isSourceDeleted(job)).thenReturn(true);
            assertThatThrownBy(() -> service.reprocess(ADMIN, job)).isInstanceOf(ConflictException.class)
                    .hasMessageContaining("retention");
            stored("listening_csv", "saved");
            assertThatThrownBy(() -> service.reprocess(ADMIN, job)).isInstanceOf(ConflictException.class)
                    .hasMessageContaining("Only failed");
            assertThatThrownBy(() -> service.cancel(ADMIN, job)).isInstanceOf(ConflictException.class);
            assertThatThrownBy(() -> service.cancel(ADMIN, UUID.randomUUID())).isInstanceOf(NotFoundException.class);
            verify(trigger, never()).processSoon(any());
        }

        @Test
        void listChecksFilters() {
            for (JobQuery bad : List.of(new JobQuery("x", null, null, 1, 20),
                    new JobQuery(null, List.of("x"), null, 1, 20), new JobQuery(null, null, "fileName:asc", 1, 20),
                    new JobQuery(null, null, null, 0, 20))) {
                assertThatThrownBy(() -> service.list(bad)).isInstanceOf(ValidationFailedException.class);
            }
            when(jobs.count(isNull(), any())).thenReturn(3L);
            assertThat(service.list(new JobQuery(null, null, null, 2, 20)).total()).isEqualTo(3);
            verify(jobs).page(null, List.of(), "createdAt", false, 20, 20);
        }

        @Test
        void queuedJobsGoToTheProcessorOfTheirKind() {
            var listening = mock(ListeningImportJobUseCase.class);
            var roadmap = mock(RoadmapImportJobUseCase.class);
            var writing = mock(WritingImportJobUseCase.class);
            var dispatch = new ImportJobDispatchService(jobs, listening, roadmap, writing);
            for (String kind : List.of("listening_csv", "roadmap_csv", "writing_file")) {
                stored(kind, "queued");
                dispatch.process(job);
            }
            verify(listening).process(job);
            verify(roadmap).process(job);
            verify(writing).process(job);
            when(listening.processQueued(5)).thenReturn(1);
            when(writing.processQueued(5)).thenReturn(2);
            assertThat(dispatch.processQueued(5)).isEqualTo(3);
        }
    }

    @Nested
    class DashboardAndLog {
        final AdminActionLogPort log = mock(AdminActionLogPort.class);
        final GetPublicProfilesUseCase profiles = mock(GetPublicProfilesUseCase.class);
        final AdminActivityLogService activity = new AdminActivityLogService(log, profiles,
                mock(AuditTargetLabels.class), settings);

        @Test
        void logShowsTheAdminNameAndChecksTheRange() {
            var entry = new AdminActionLogPort.Entry(UUID.randomUUID(), ADMIN, "user.suspend", "user", "1", Map.of(), NOW);
            when(log.page(any(), anyInt(), anyInt())).thenReturn(List.of(entry));
            when(log.count(any())).thenReturn(1L);
            when(profiles.publicProfiles(anyCollection())).thenReturn(Map.of(ADMIN,
                    new PublicProfile(ADMIN, "An", "an", null, null)), Map.of());
            assertThat(activity.search(null, " ", LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 2), 1, 20).items()
                    .getFirst().adminName()).isEqualTo("An");
            // Hết ngày 02/12 theo giờ Việt Nam
            verify(log).count(new AdminActionLogPort.Filter(null, List.of(), Instant.parse("2026-11-30T17:00:00Z"),
                    Instant.parse("2026-12-02T17:00:00Z")));
            assertThat(activity.list(null, null, null, null, 1, 20).items().getFirst().adminName()).isNull();
            assertThatThrownBy(() -> activity.list(null, null, NOW, NOW, 1, 20))
                    .isInstanceOf(ValidationFailedException.class);
        }

        @Test
        void dashboardComparesWithThePreviousPeriod() {
            var users = mock(UserAdministrationUseCase.class);
            var stats = mock(LearnerStatsUseCase.class);
            var lessons = mock(LessonCompletionStatsUseCase.class);
            var feedback = mock(AppFeedbackAdminUseCase.class);
            LocalDate today = LocalDate.of(2026, 12, 22);
            when(users.learnerCounts(any(), any(), any())).thenReturn(new LearnerCounts(50, 3, Map.of(today, 3L),
                    Map.of("A1", 50L)));
            when(users.newLearnersPerDay(any(), any(), any())).thenReturn(Map.of(LocalDate.of(2026, 12, 10), 2L));
            when(users.learnersRegisteredBefore(any())).thenReturn(40L);
            when(stats.totalLessonsCompleted()).thenReturn(100L);
            when(lessons.firstCompletionsSince(any())).thenReturn(30L);
            when(feedback.ratingSummary()).thenReturn(new RatingSummary(4.5, 2, Map.of()));
            var service = new AdminDashboardService(users, stats, lessons, feedback, activity, settings, clock);

            var week = service.dashboard(null);
            assertThat(week.from()).isEqualTo(LocalDate.of(2026, 12, 16));
            assertThat(week.newLearnerSeries()).hasSize(7).last().isEqualTo(new Point(today, 3));
            assertThat(week.previous().from()).isEqualTo(LocalDate.of(2026, 12, 9));
            assertThat(week.previous().newLearnerSeries()).hasSize(7);
            assertThat(week.previous().newLearners()).isEqualTo(2);
            assertThat(week.previous().totalLearners()).isEqualTo(40);
            assertThat(week.previous().lessonsCompleted()).isEqualTo(70);
            assertThat(service.dashboard("month").newLearnerSeries()).hasSize(30);
            assertThat(service.dashboard("year").newLearnerSeries()).hasSize(12).last()
                    .isEqualTo(new Point(LocalDate.of(2026, 12, 1), 3));
            assertThatThrownBy(() -> service.dashboard("day")).isInstanceOf(ValidationFailedException.class);
        }
    }
}
