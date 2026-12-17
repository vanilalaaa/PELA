package com.pela.social.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SocialDomainTest {

    static final UUID A = UUID.fromString("00000000-0000-0000-0000-00000000000a");
    static final UUID B = UUID.fromString("00000000-0000-0000-0000-00000000000b");

    @Test
    void relationDependsOnSide() {
        Friendship pending = new Friendship(UUID.randomUUID(), A, B, Friendship.PENDING, Instant.EPOCH);
        assertThat(pending.relationFor(A)).isEqualTo(Relation.OUTGOING);
        assertThat(pending.relationFor(B)).isEqualTo(Relation.INCOMING);
        assertThat(pending.other(B)).isEqualTo(A);
        Friendship accepted = new Friendship(UUID.randomUUID(), A, B, Friendship.ACCEPTED, Instant.EPOCH);
        assertThat(accepted.relationFor(B)).isEqualTo(Relation.FRIEND);
        Friendship rejected = new Friendship(UUID.randomUUID(), A, B, Friendship.REJECTED, Instant.EPOCH);
        assertThat(rejected.relationFor(A)).isEqualTo(Relation.NONE);
    }

    @Test
    void onlySenderCancelsAndOnlyRecipientAnswers() {
        assertThat(RequestAction.CANCEL.allowedFor(true)).isTrue();
        assertThat(RequestAction.CANCEL.allowedFor(false)).isFalse();
        assertThat(RequestAction.ACCEPT.allowedFor(true)).isFalse();
        assertThat(RequestAction.REJECT.allowedFor(false)).isTrue();
        assertThat(RequestAction.parse(" Accept ")).contains(RequestAction.ACCEPT);
        assertThat(RequestAction.parse("block")).isEmpty();
    }

    @Test
    void otherReasonNeedsNoteWithinLimit() {
        assertThat(ReportPolicy.check(ReportReason.OTHER, "  ").invalidField()).contains("note");
        assertThat(ReportPolicy.check(ReportReason.OTHER, " rude ").note()).isEqualTo("rude");
        assertThat(ReportPolicy.check(ReportReason.SPAM, null).invalidField()).isEmpty();
        assertThat(ReportPolicy.check(ReportReason.SPAM, "x".repeat(201)).invalidField()).contains("note");
        assertThat(ReportPolicy.check(ReportReason.SPAM, "ữ".repeat(200)).invalidField()).isEmpty();
        assertThat(ReportReason.parse("offensive_name")).contains(ReportReason.OFFENSIVE_NAME);
        assertThat(ReportReason.parse("OTHER")).isEmpty();
    }
}
