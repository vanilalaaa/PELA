package com.pela.platform;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockingDetails;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.pela.gamification.adapter.in.job.LeaderboardRecomputeJob;
import com.pela.gamification.application.port.in.RecomputeLeaderboardUseCase;
import java.lang.reflect.Constructor;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.boot.convert.DurationStyle;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.type.filter.RegexPatternTypeFilter;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.support.CronExpression;
import org.springframework.util.ClassUtils;

/**
 * Mọi job @Scheduled (AutoUnsuspend, chấm lại Writing, tính lại bảng xếp hạng, các job dọn dẹp…): có gọi use case, lịch mặc
 * định trong code hợp lệ và trùng application.yml.
 */
class ScheduledJobsTest {

    private static final Pattern PLACEHOLDER = Pattern.compile("\\$\\{(pela\\.jobs\\.[a-z-]+):(.+)}");

    /** Tự tìm job mới nên thêm job mà quên khai lịch trong application.yml thì test lỗi. */
    static Stream<Method> jobs() {
        var scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new RegexPatternTypeFilter(Pattern.compile("com\\.pela\\.\\w+\\.adapter\\.in\\.job\\.\\w+")));
        List<Method> methods = new ArrayList<>();
        scanner.findCandidateComponents("com.pela").forEach(bean -> Arrays.stream(ClassUtils.resolveClassName(
                        bean.getBeanClassName(), null).getDeclaredMethods())
                .filter(m -> m.isAnnotationPresent(Scheduled.class)).forEach(methods::add));
        return methods.stream();
    }

    @Test
    void findsTheKnownJobs() {
        assertThat(jobs().map(m -> m.getDeclaringClass().getSimpleName())).contains("SuspensionReleaseJob",
                "WritingGradingJob", "LeaderboardRecomputeJob", "NotificationPurgeJob", "ImportSourcePurgeJob",
                "ScreenshotCleanupJob", "UnusedScreenshotPurgeJob", "AccountPurgeJob",
                "UserReportPurgeJob", "AppReportPurgeJob", "SyncLogPurgeJob", "SyncConflictPurgeJob");
    }

    @ParameterizedTest
    @MethodSource("jobs")
    void defaultScheduleIsValidAndMatchesApplicationYml(Method job) throws Exception {
        PropertySource<?> yml = new YamlPropertySourceLoader()
                .load("application.yml", new FileSystemResource("src/main/resources/application.yml")).get(0);
        Scheduled scheduled = job.getAnnotation(Scheduled.class);
        boolean cron = !scheduled.cron().isEmpty();
        Matcher placeholder = PLACEHOLDER.matcher(cron ? scheduled.cron() : scheduled.fixedDelayString());
        assertThat(placeholder.matches()).as("schedule of %s", job).isTrue();
        String fallback = placeholder.group(2);
        Object configured = yml.getProperty(placeholder.group(1));
        assertThat(configured).as("%s in application.yml", placeholder.group(1)).isEqualTo(fallback);
        if (cron) {
            assertThat(CronExpression.isValidExpression(fallback)).isTrue();
        } else {
            assertThat(DurationStyle.detectAndParse(fallback)).isPositive();
        }
    }

    @ParameterizedTest
    @MethodSource("jobs")
    void runCallsTheUseCase(Method job) throws Exception {
        Constructor<?> constructor = job.getDeclaringClass().getDeclaredConstructors()[0];
        constructor.setAccessible(true);
        List<Object> mocks = new ArrayList<>();
        Object[] args = Arrays.stream(constructor.getParameterTypes()).map(type -> {
            if (type == boolean.class) {
                return (Object) true;
            }
            if (type == int.class) {
                return (Object) 10;
            }
            Object useCase = mock(type);
            mocks.add(useCase);
            return useCase;
        }).toArray();

        job.setAccessible(true);
        job.invoke(constructor.newInstance(args));

        assertThat(mocks).isNotEmpty().allSatisfy(m -> assertThat(mockingDetails(m).getInvocations()).isNotEmpty());
    }

    @Test
    void leaderboardJobSurvivesFailuresAndCanBeDisabled() {
        RecomputeLeaderboardUseCase recompute = mock(RecomputeLeaderboardUseCase.class);
        new LeaderboardRecomputeJob(recompute, false).run();
        verifyNoInteractions(recompute);
        when(recompute.recomputeIfDue()).thenThrow(new IllegalStateException("db down"));
        assertThatCode(() -> new LeaderboardRecomputeJob(recompute, true).run()).doesNotThrowAnyException();
    }
}
