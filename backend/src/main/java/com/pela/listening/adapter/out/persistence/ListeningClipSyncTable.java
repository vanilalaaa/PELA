package com.pela.listening.adapter.out.persistence;

import com.pela.shared.adapter.out.persistence.JdbcSyncTable;
import com.pela.shared.application.port.out.SyncTablePort;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

/** listening_clip trong GET /sync/pull; bài chưa có audio (pending://) chưa phát cho learner. */
@Configuration
public class ListeningClipSyncTable {

    @Bean
    SyncTablePort listeningClipTable(JdbcTemplate jdbc) {
        return new JdbcSyncTable("listeningClip", jdbc, """
                SELECT clip_id::text AS sync_id,
                       status = 'published' AND cefr_level = :level AND audio_url NOT LIKE 'pending://%' AS sync_visible,
                       sync_xid AS sync_changed, topic, title, cefr_level AS "cefrLevel", order_index AS "orderIndex",
                       duration_sec AS "durationSec", created_at AS "createdAt"
                FROM listening_clip
                """);
    }
}
