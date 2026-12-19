package com.pela.srs.application.usecase;

import com.pela.shared.application.port.out.SettingsPort;
import com.pela.srs.domain.Sm2Parameters;
import org.springframework.stereotype.Component;

/** Đọc tham số SM-2 từ system_setting (MNT-3). Thiếu key nào thì lỗi, không có giá trị mặc định trong code. */
@Component
public class Sm2Settings {

    private final SettingsPort settings;

    public Sm2Settings(SettingsPort settings) {
        this.settings = settings;
    }

    public Sm2Parameters current() {
        int[] intervals = settings.requiredJson("srs.first_intervals_days", int[].class);
        if (intervals.length != 2) {
            throw new IllegalStateException("system_setting srs.first_intervals_days must have 2 elements");
        }
        return new Sm2Parameters(
                settings.requiredDouble("srs.default_ef"),
                settings.requiredDouble("srs.ef_floor"),
                settings.requiredInt("srs.quality_correct"),
                settings.requiredInt("srs.quality_incorrect"),
                settings.requiredInt("srs.reinforce_after_incorrect"),
                intervals[0],
                intervals[1],
                settings.requiredDouble("srs.weak_graduation_ef"),
                settings.requiredInt("srs.weak_error_count"));
    }
}
