package com.pela.writing.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class WritingTitleTest {

    @Test
    void titleFallsBackToTheFirstEightWords() {
        assertThat(WritingTitle.display("My trip", "a b c")).isEqualTo("My trip");
        assertThat(WritingTitle.display(null, "one two\nthree  four five six seven eight nine"))
                .isEqualTo("one two three four five six seven eight");
        assertThat(WritingTitle.display(null, "x".repeat(150))).hasSize(100);
        assertThat(WritingTitle.display(null, " ")).isNull();
        assertThat(WritingTitle.normalize("  a \n b ")).isEqualTo("a b");
        assertThat(WritingTitle.normalize("  ")).isNull();
    }

    @Test
    void lengthsCountUnicodeCharacters() {
        assertThat(WritingTitle.isTooLong("😀".repeat(100))).isFalse();
        assertThat(WritingTitle.isTooLong("a".repeat(101))).isTrue();
        assertThat(WritingTitle.excerpt("😀".repeat(200))).isEqualTo("😀".repeat(140));
        assertThat(WritingTitle.excerpt("a  b")).isEqualTo("a b");
    }

    @Test
    void topicMatchesInterestByWordPrefix() {
        assertThat(TopicPreference.rank("Technology", List.of("travel", "tech"))).isEqualTo(1);
        assertThat(TopicPreference.rank("Food & Sports", List.of("sport"))).isZero();
        assertThat(TopicPreference.rank("Biotech", List.of("tech"))).isEqualTo(Integer.MAX_VALUE);
        assertThat(TopicPreference.rank("Work", List.of())).isEqualTo(Integer.MAX_VALUE);
    }
}
