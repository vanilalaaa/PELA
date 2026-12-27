package com.pela.writing.domain;

import java.util.List;
import java.util.Locale;

/**
 * Khớp chủ đề với sở thích trong khảo sát (UC-10 bước 1). Sở thích là khoá ngắn (travel, tech, sport…) nên khớp khi một từ
 * của chủ đề bắt đầu bằng khoá đó: tech → "Technology", sport → "Sports".
 */
public final class TopicPreference {

    private TopicPreference() {
    }

    /** Vị trí của sở thích đầu tiên khớp; {@link Integer#MAX_VALUE} nếu không khớp. */
    public static int rank(String topic, List<String> interests) {
        String[] words = topic.toLowerCase(Locale.ROOT).split("[^\\p{L}\\p{N}]+");
        for (int i = 0; i < interests.size(); i++) {
            String key = interests.get(i) == null ? "" : interests.get(i).strip().toLowerCase(Locale.ROOT);
            for (String word : words) {
                if (!key.isEmpty() && word.startsWith(key)) {
                    return i;
                }
            }
        }
        return Integer.MAX_VALUE;
    }
}
