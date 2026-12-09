package com.pela.notification.adapter.in.web;

import com.pela.notification.application.port.in.DeviceUseCase;
import com.pela.notification.application.port.in.NotificationInboxUseCase;
import com.pela.notification.application.port.in.NotificationInboxUseCase.InboxPage;
import com.pela.notification.application.port.in.NotificationSettingsUseCase;
import com.pela.notification.domain.NotificationPreferences;
import com.pela.shared.adapter.in.web.CurrentUserId;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Mục 6.2.9: cài đặt thông báo, thiết bị, hộp thông báo (UC-27, SI-4). */
@RestController
public class NotificationController {

    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");

    private final NotificationSettingsUseCase settings;
    private final DeviceUseCase devices;
    private final NotificationInboxUseCase inbox;

    public NotificationController(NotificationSettingsUseCase settings, DeviceUseCase devices,
            NotificationInboxUseCase inbox) {
        this.settings = settings;
        this.devices = devices;
        this.inbox = inbox;
    }

    @GetMapping("/v1/settings/notifications")
    public SettingsView get(@CurrentUserId UUID userId) {
        return SettingsView.of(settings.get(userId));
    }

    @PatchMapping("/v1/settings/notifications")
    public SettingsView update(@CurrentUserId UUID userId, @RequestBody SettingsPatch body) {
        return SettingsView.of(settings.update(userId, body.toPatch()));
    }

    @PutMapping("/v1/devices/{deviceId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void register(@CurrentUserId UUID userId, @PathVariable String deviceId, @RequestBody DeviceRequest body) {
        devices.register(userId, deviceId, body.platform(), body.pushToken());
    }

    @DeleteMapping("/v1/devices/{deviceId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unregister(@CurrentUserId UUID userId, @PathVariable String deviceId) {
        devices.unregister(userId, deviceId);
    }

    @GetMapping("/v1/notifications")
    public InboxPage list(@CurrentUserId UUID userId, @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int limit) {
        return inbox.list(userId, page, limit);
    }

    @PostMapping("/v1/notifications/read")
    public Map<String, Integer> read(@CurrentUserId UUID userId, @RequestBody ReadRequest body) {
        return Map.of("unreadCount", inbox.markRead(userId, body.notificationIds(), Boolean.TRUE.equals(body.all())));
    }

    public record SettingsView(boolean masterEnabled, boolean dailyReminder, String remindTime, boolean streakAtRisk,
            boolean newContent, boolean friendRequest, boolean friendOvertake, boolean writingFeedback) {

        static SettingsView of(NotificationPreferences p) {
            return new SettingsView(p.masterEnabled(), p.dailyReminder(), p.remindTime().format(HH_MM),
                    p.streakAtRisk(), p.newContent(), p.friendRequest(), p.friendOvertake(), p.writingFeedback());
        }
    }

    public record SettingsPatch(Boolean masterEnabled, Boolean dailyReminder, String remindTime, Boolean streakAtRisk,
            Boolean newContent, Boolean friendRequest, Boolean friendOvertake, Boolean writingFeedback) {

        NotificationPreferences.Patch toPatch() {
            LocalTime time = null;
            if (remindTime != null) {
                try {
                    time = LocalTime.parse(remindTime, HH_MM);
                } catch (DateTimeParseException ex) {
                    throw new ValidationFailedException("VALIDATION_FAILED", "remindTime must be HH:mm",
                            List.of(Map.of("field", "remindTime", "message", "remindTime must be HH:mm")));
                }
            }
            return new NotificationPreferences.Patch(masterEnabled, dailyReminder, time, streakAtRisk, newContent,
                    friendRequest, friendOvertake, writingFeedback);
        }
    }

    public record DeviceRequest(String platform, String pushToken) {
    }

    public record ReadRequest(List<UUID> notificationIds, Boolean all) {
    }
}
