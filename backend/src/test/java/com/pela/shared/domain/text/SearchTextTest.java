package com.pela.shared.domain.text;

import static org.assertj.core.api.Assertions.assertThat;

import java.text.Normalizer;
import org.junit.jupiter.api.Test;

class SearchTextTest {

    @Test
    void removesVietnameseDiacriticsAndLowercases() {
        assertThat(SearchText.normalize("  Nguyễn   Thị Đào ")).isEqualTo("nguyen thi dao");
        assertThat(SearchText.normalize("ĐẶNG Ước")).isEqualTo("dang uoc");
    }

    @Test
    void acceptsDecomposedInput() {
        assertThat(SearchText.normalize(Normalizer.normalize("Hoàng", Normalizer.Form.NFD))).isEqualTo("hoang");
    }

    @Test
    void translateTablesHaveSameLength() {
        assertThat(SearchText.FROM).hasSameSizeAs(SearchText.TO);
        assertThat(SearchText.normalize(null)).isEmpty();
    }
}
