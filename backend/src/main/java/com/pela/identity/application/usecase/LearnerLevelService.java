package com.pela.identity.application.usecase;

import com.pela.identity.application.port.in.LearnerLevelUseCase;
import com.pela.identity.application.port.out.AccountProfilePort;
import com.pela.identity.application.port.out.UserAccountPort;
import com.pela.identity.domain.UserAccount;
import com.pela.shared.domain.CefrLevel;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class LearnerLevelService implements LearnerLevelUseCase {

    private final UserAccountPort accounts;
    private final AccountProfilePort profiles;

    LearnerLevelService(UserAccountPort accounts, AccountProfilePort profiles) {
        this.accounts = accounts;
        this.profiles = profiles;
    }

    @Override
    public Optional<CefrLevel> currentLevel(UUID userId) {
        return accounts.findById(userId).map(UserAccount::cefrLevel).flatMap(CefrLevel::parse);
    }

    @Override
    public void setLevel(UUID userId, CefrLevel level) {
        profiles.setCefrLevel(userId, level.name());
    }
}
