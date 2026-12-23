package com.pela.platform.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;
import org.junit.jupiter.api.Test;

class ReportScreenshotTest {

    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0};
    private static final byte[] PNG = {(byte) 0x89, 'P', 'N', 'G', 0x0D, 0x0A, 0x1A, 0x0A};

    @Test
    void onlyJpegAndPng() {
        assertThat(ReportScreenshot.extension("image/jpeg")).contains("jpg");
        assertThat(ReportScreenshot.extension("IMAGE/PNG")).contains("png");
        assertThat(ReportScreenshot.extension("image/svg+xml")).isEmpty();
        assertThat(ReportScreenshot.extension(null)).isEmpty();
    }

    @Test
    void pathBelongsToTheUserItWasIssuedFor() {
        UUID user = UUID.randomUUID();
        String path = ReportScreenshot.path(user, UUID.randomUUID(), "png");
        assertThat(ReportScreenshot.belongsTo(user, path)).isTrue();
        assertThat(ReportScreenshot.belongsTo(UUID.randomUUID(), path)).isFalse();
        assertThat(ReportScreenshot.belongsTo(user, user + "/x/" + UUID.randomUUID() + ".png")).isFalse();
        assertThat(ReportScreenshot.belongsTo(user, path.replace(".png", ".exe"))).isFalse();
        assertThat(ReportScreenshot.belongsTo(user, null)).isFalse();
    }

    @Test
    void contentMustMatchTheExtension() {
        assertThat(ReportScreenshot.matchesContent("a.png", PNG)).isTrue();
        assertThat(ReportScreenshot.matchesContent("a.jpg", JPEG)).isTrue();
        assertThat(ReportScreenshot.matchesContent("a.jpg", PNG)).isFalse();
        assertThat(ReportScreenshot.matchesContent("a.png", new byte[] {1})).isFalse();
        assertThat(ReportScreenshot.matchesContent("a.png", null)).isFalse();
    }
}
