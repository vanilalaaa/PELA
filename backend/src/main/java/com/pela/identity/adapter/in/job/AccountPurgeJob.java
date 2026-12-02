package com.pela.identity.adapter.in.job;

import com.pela.identity.application.port.in.PurgeDeletedAccountsUseCase;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** DI-3 / BR-33: mỗi ngày xoá hẳn tài khoản đã chờ xoá quá account.deletion_grace_days ngày. */
@Component
public class AccountPurgeJob {

    private static final Logger log = LoggerFactory.getLogger(AccountPurgeJob.class);

    private final PurgeDeletedAccountsUseCase purge;

    public AccountPurgeJob(PurgeDeletedAccountsUseCase purge) {
        this.purge = purge;
    }

    @Scheduled(cron = "${pela.jobs.account-purge-cron:0 15 4 * * *}")
    public void run() {
        int purged = purge.purgeDue();
        if (purged > 0) {
            log.info("Purged {} deleted accounts", purged);
        }
    }
}
