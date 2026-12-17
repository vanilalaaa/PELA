package com.pela.identity.adapter.in.job;

import com.pela.identity.application.port.in.UserAdministrationUseCase;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** K21: thử lại cấm/gỡ cấm phiên ở Supabase Auth đã lỗi lúc Admin thao tác (backoff tới 60 phút). */
@Component
public class AuthBanSyncJob {

    private static final Logger log = LoggerFactory.getLogger(AuthBanSyncJob.class);

    private final UserAdministrationUseCase users;

    public AuthBanSyncJob(UserAdministrationUseCase users) {
        this.users = users;
    }

    @Scheduled(fixedDelayString = "${pela.jobs.auth-ban-sync-delay:PT1M}")
    public void run() {
        int done = users.retryAuthSync();
        if (done > 0) {
            log.info("Synced {} pending Supabase bans", done);
        }
    }
}
