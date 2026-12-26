package com.pela.listening.application.usecase;

import com.pela.listening.application.port.in.ListeningClipAdminUseCase;
import com.pela.listening.application.port.in.ListeningDrafts.GeneratedAudio;
import com.pela.listening.application.port.in.ListeningDrafts.LineDraft;
import com.pela.listening.application.port.out.ListeningClipPort;
import com.pela.listening.application.port.out.ListeningClipPort.ClipChange;
import com.pela.listening.application.port.out.ListeningClipPort.Line;
import com.pela.listening.application.port.out.ListeningClipPort.QuestionChange;
import com.pela.listening.application.port.out.ListeningClipPort.StoredClip;
import com.pela.listening.application.port.out.ListeningClipPort.StoredQuestion;
import com.pela.listening.domain.AudioFingerprint;
import com.pela.listening.domain.ClipSpec;
import com.pela.listening.domain.ImportIssue;
import com.pela.listening.domain.ListeningClipValidator;
import com.pela.listening.domain.WavInfo;
import com.pela.shared.application.port.out.AdminAuditPort;
import com.pela.shared.application.port.out.ClockPort;
import com.pela.shared.application.port.out.SettingsPort;
import com.pela.shared.application.port.out.StoragePort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.application.usecase.AdminInputs;
import com.pela.shared.domain.Paging;
import com.pela.shared.domain.exception.ConflictException;
import com.pela.shared.domain.exception.NotFoundException;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.IntStream;
import org.springframework.stereotype.Service;

/** UC-19: sửa / retire bài nghe đã lưu (BR-14, BR-34, BR-35, BR-37). */
@Service
public class ListeningClipAdminService implements ListeningClipAdminUseCase {

    private static final String TARGET = "listening_clip";

    private final ListeningClipPort clips;
    private final ListeningAudioSynthesizer synthesizer;
    private final ListeningImportService imports;
    private final StoragePort storage;
    private final AdminAuditPort audit;
    private final TransactionPort tx;
    private final SettingsPort settings;
    private final ClockPort clock;

    public ListeningClipAdminService(ListeningClipPort clips, ListeningAudioSynthesizer synthesizer,
            ListeningImportService imports, StoragePort storage, AdminAuditPort audit, TransactionPort tx,
            SettingsPort settings, ClockPort clock) {
        this.clips = clips;
        this.synthesizer = synthesizer;
        this.imports = imports;
        this.storage = storage;
        this.audit = audit;
        this.tx = tx;
        this.settings = settings;
        this.clock = clock;
    }

    @Override
    public ClipPage list(ClipFilter f) {
        AdminInputs.requirePaging(f.page(), f.limit());
        if (f.status() != null && !f.status().equals("published") && !f.status().equals("retired")) {
            throw AdminInputs.invalid("status", "status must be published or retired");
        }
        var sort = AdminInputs.sort(f.sort(), SORT_FIELDS, new AdminInputs.Sort("createdAt", false));
        String q = f.q() == null || f.q().isBlank() ? null : f.q().strip();
        return new ClipPage(clips.page(f.status(), f.topic(), f.cefrLevel(), q, sort.field(), sort.ascending(),
                Paging.offset(f.page(), f.limit()), f.limit()), f.page(), f.limit(), clips.count(f.status(), f.topic(), f.cefrLevel(), q));
    }

    @Override
    public java.util.Map<UUID, String> titles(java.util.Collection<UUID> clipIds) {
        return clipIds.isEmpty() ? java.util.Map.of() : clips.titles(clipIds);
    }

    @Override
    public ClipDetail detail(UUID clipId) {
        return toDetail(load(clipId));
    }

    @Override
    public AudioPreview previewAudio(UUID adminId, UUID clipId, AudioRequest request) {
        StoredClip stored = load(clipId);
        ClipSpec clip = merged(stored, null, request.cefrLevel(), request.voices(), request.lines(), null,
                null);
        requireValid(clip);
        GeneratedAudio audio = synthesizer.synthesize(clip);
        storage.upload(StoragePort.IMPORTS_BUCKET, previewPath(clipId, audio.fingerprint()), audio.wav(), "audio/wav");
        String url = storage.signedUrl(StoragePort.IMPORTS_BUCKET, previewPath(clipId, audio.fingerprint()), urlTtl());
        return new AudioPreview(audio.fingerprint(), audio.fingerprint(), url, audio.durationSec());
    }

    @Override
    public ClipDetail update(UUID adminId, UUID clipId, UpdateCommand command) {
        StoredClip stored = load(clipId);
        requireEditable(stored, command.baseVersion());
        ClipSpec clip = merged(stored, command.topic(), command.cefrLevel(), command.voices(), command.lines(),
                command.title(), command.questions());
        requireValid(clip);

        String currentFingerprint = AudioFingerprint.of(spec(stored));
        String newFingerprint = AudioFingerprint.of(clip);
        String audioPath = null;
        Integer duration = null;
        String model = null;
        if (!newFingerprint.equals(currentFingerprint)) {
            // BR-37: lời thoại, giọng hoặc cấp đổi thì audio phải được sinh lại và nghe thử trước khi lưu
            if (command.audioToken() == null || !command.audioToken().equals(newFingerprint)) {
                throw new ConflictException("AUDIO_REGENERATION_REQUIRED",
                        "Transcript, voices or level changed: generate the audio again before saving",
                        Map.of("fingerprint", newFingerprint));
            }
            byte[] wav = storage.download(StoragePort.IMPORTS_BUCKET, previewPath(clipId, newFingerprint));
            duration = WavInfo.durationSeconds(wav);
            model = settings.requiredString(ListeningAudioSynthesizer.TTS_MODEL_SETTING);
            audioPath = clipId + "/" + newFingerprint + ".wav";
            storage.upload(StoragePort.LISTENING_AUDIO_BUCKET, audioPath, wav, "audio/wav");
        }

        Map<String, String> voices = new LinkedHashMap<>();
        clip.speakers().forEach(s -> voices.put(s, clip.voices().get(s).strip()));
        ClipChange change = new ClipChange(clip.title().strip(),
                clip.lines().stream().map(l -> new Line(l.speaker().strip(), l.en().strip(), l.vi().strip())).toList(),
                voices, audioPath, duration, model, audioPath == null ? null : ListeningAudioSynthesizer.AUDIO_FORMAT);
        Map<UUID, StoredQuestion> storedById = stored.questions().stream()
                .collect(Collectors.toMap(StoredQuestion::questionId, Function.identity()));
        List<QuestionChange> questionChanges = (command.questions() == null ? List.<QuestionEdit>of()
                : command.questions()).stream().map(e -> {
                    StoredQuestion q = storedById.get(e.questionId());
                    return new QuestionChange(e.questionId(),
                            (e.text() != null ? e.text() : q.text()).strip(),
                            (e.options() != null ? e.options() : q.options()).stream().map(String::strip).toList(),
                            (e.answer() != null ? e.answer() : q.answer()).strip().toUpperCase(Locale.ROOT),
                            (e.explanation() != null ? e.explanation() : q.explanation()).strip(), e.evidenceLine());
                }).collect(Collectors.toCollection(ArrayList::new));
        // Câu không sửa nhưng lời thoại đổi: câu căn cứ phải trỏ theo lời thoại mới
        Set<UUID> edited = questionChanges.stream().map(QuestionChange::questionId).collect(Collectors.toSet());
        stored.questions().stream()
                .filter(q -> q.status().equals("active") && !edited.contains(q.questionId()))
                .filter(q -> !Objects.equals(q.evidenceLine(), relocated(q.evidenceLine(), stored, command.lines())))
                .forEach(q -> questionChanges.add(new QuestionChange(q.questionId(), q.text(), q.options(), q.answer(),
                        q.explanation(), relocated(q.evidenceLine(), stored, command.lines()))));

        ClipDetail before = toDetail(stored);
        return tx.inTransaction(() -> {
            clips.lockForEdit(clipId);
            // So lại sau khi khoá: Admin khác có thể vừa lưu trong lúc chép audio
            StoredClip current = load(clipId);
            requireEditable(current, command.baseVersion());
            if (!current.topic().equals(stored.topic()) || !current.cefrLevel().equals(stored.cefrLevel())) {
                throw new ConflictException("CLIP_MOVED", "The clip was moved by another admin; reload and try again",
                        null);
            }
            // Chuyển nhóm trước: khoá nhóm rồi mới khoá dòng, cùng thứ tự với reorder
            if (!clip.topic().equals(stored.topic()) || !clip.cefrLevel().equals(stored.cefrLevel())) {
                clips.move(clipId, clip.topic(), clip.cefrLevel());
            }
            clips.update(clipId, change, questionChanges);
            ClipDetail after = toDetail(load(clipId));
            audit.record(adminId, "listening_clip.update", TARGET, clipId.toString(),
                    Map.of("before", auditView(before), "after", auditView(after)));
            return after;
        });
    }

    @Override
    public List<ClipPosition> reorder(UUID adminId, String topic, String cefrLevel, List<UUID> clipIds) {
        if (topic == null || topic.isBlank()) {
            throw AdminInputs.invalid("topic", "topic is required");
        }
        if (cefrLevel == null || !ListeningClipValidator.CEFR_LEVELS.contains(cefrLevel)) {
            throw AdminInputs.invalid("cefrLevel", "unknown CEFR level");
        }
        if (clipIds == null || clipIds.isEmpty() || clipIds.contains(null)) {
            throw AdminInputs.invalid("clipIds", "clipIds is required");
        }
        String group = topic.strip();
        return tx.inTransaction(() -> {
            List<UUID> before = clips.reorder(group, cefrLevel, clipIds)
                    .orElseThrow(() -> new ValidationFailedException("CLIP_ORDER_MISMATCH",
                            "clipIds must be exactly the published clips of this topic and level", null));
            if (!before.equals(clipIds)) {
                audit.record(adminId, "listening_clip.reorder", TARGET, clipIds.getFirst().toString(),
                        Map.of("topic", group, "cefrLevel", cefrLevel, "before", Map.of("clipIds", before), "after",
                                Map.of("clipIds", clipIds)));
            }
            return IntStream.range(0, clipIds.size()).mapToObj(i -> new ClipPosition(clipIds.get(i), i + 1)).toList();
        });
    }

    @Override
    public ClipDetail retire(UUID adminId, UUID clipId) {
        StoredClip stored = load(clipId);
        if (stored.status().equals("retired")) {
            return toDetail(stored);
        }
        return tx.inTransaction(() -> {
            clips.lockForEdit(clipId);
            clips.retire(clipId, clock.now());
            audit.record(adminId, "listening_clip.retire", TARGET, clipId.toString(),
                    Map.of("before", Map.of("status", stored.status()), "after", Map.of("status", "retired")));
            return toDetail(load(clipId));
        });
    }

    /** Bài đã retire thì không sửa; bài đã đổi so với {@code baseVersion} thì 409 CLIP_CHANGED (API-93). */
    private static void requireEditable(StoredClip clip, String baseVersion) {
        if (clip.status().equals("retired")) {
            throw new ConflictException("CLIP_RETIRED", "Retired clips cannot be edited", null);
        }
        if (baseVersion != null && !baseVersion.equals(ClipVersion.of(clip))) {
            throw new ConflictException("CLIP_CHANGED", "The clip was changed after it was loaded; reload and try again",
                    Map.of("current", Map.of("topic", clip.topic(), "cefrLevel", clip.cefrLevel(), "orderIndex",
                            clip.orderIndex())));
        }
    }

    /** Ghép bản sửa vào bài đã lưu; trường null giữ nguyên. Câu hỏi được nhận diện bằng questionId. */
    private static ClipSpec merged(StoredClip stored, String topic, String cefrLevel, Map<String, String> voices, List<LineDraft> lines, String title,
            List<QuestionEdit> edits) {
        ClipSpec base = spec(stored);
        Map<UUID, QuestionEdit> byId = edits == null ? Map.of()
                : edits.stream().filter(e -> e.questionId() != null)
                        .collect(Collectors.toMap(QuestionEdit::questionId, Function.identity(), (a, b) -> b));
        if (edits != null) {
            for (QuestionEdit e : edits) {
                if (e.questionId() == null || stored.questions().stream().noneMatch(q -> q.questionId().equals(e.questionId()))) {
                    throw new ValidationFailedException("QUESTION_NOT_IN_CLIP", "Question does not belong to this clip",
                            Map.of("questionId", String.valueOf(e.questionId())));
                }
            }
        }
        List<ClipSpec.Question> questions = stored.questions().stream()
                .filter(q -> q.status().equals("active"))
                .map(q -> {
                    QuestionEdit e = byId.get(q.questionId());
                    return new ClipSpec.Question(null, q.type(),
                            e != null && e.text() != null ? e.text() : q.text(),
                            e != null && e.options() != null ? e.options() : q.options(),
                            e != null && e.answer() != null ? e.answer() : q.answer(),
                            e != null && e.explanation() != null ? e.explanation() : q.explanation(),
                            e != null ? e.evidenceLine() : relocated(q.evidenceLine(), stored, lines));
                })
                .toList();
        return new ClipSpec(null, null, title != null ? title : base.title(),
                topic != null ? topic.strip() : base.topic(),
                cefrLevel != null ? cefrLevel.strip().toUpperCase(Locale.ROOT) : base.cefrLevel(),
                voices != null ? voices : base.voices(),
                lines != null ? ListeningDraftMapper.lines(lines) : base.lines(), questions);
    }

    /** Thêm/bớt câu thoại thì tìm lại đúng câu căn cứ cũ; không còn câu đó thì bỏ. Số câu không đổi thì giữ chỉ số. */
    private static Integer relocated(Integer evidence, StoredClip stored, List<LineDraft> lines) {
        if (evidence == null || lines == null || lines.size() == stored.transcript().size()) {
            return evidence;
        }
        if (evidence < 0 || evidence >= stored.transcript().size()) {
            return null;
        }
        Line old = stored.transcript().get(evidence);
        for (int i = 0; i < lines.size(); i++) {
            LineDraft line = lines.get(i);
            if (line.speaker() != null && line.en() != null && line.speaker().strip().equals(old.speaker())
                    && line.en().strip().equals(old.en())) {
                return i;
            }
        }
        return null;
    }

    private static ClipSpec spec(StoredClip stored) {
        return new ClipSpec(null, null, stored.title(), stored.topic(), stored.cefrLevel(), stored.voices(),
                stored.transcript().stream().map(l -> new ClipSpec.Line(null, l.speaker(), l.en(), l.vi())).toList(),
                stored.questions().stream()
                        .map(q -> new ClipSpec.Question(null, q.type(), q.text(), q.options(), q.answer(),
                                q.explanation(), q.evidenceLine()))
                        .toList());
    }

    private void requireValid(ClipSpec clip) {
        List<ImportIssue> issues = ListeningClipValidator.validate(0, clip, imports.limits());
        if (!issues.isEmpty()) {
            throw new ValidationFailedException("LISTENING_CLIP_INVALID", "Clip breaks BR-37",
                    Map.of("issues", issues.stream().map(ListeningDraftMapper::toIssue).toList()));
        }
    }

    private StoredClip load(UUID clipId) {
        return clips.find(clipId)
                .orElseThrow(() -> new NotFoundException("CLIP_NOT_FOUND", "Listening clip not found", null));
    }

    private ClipDetail toDetail(StoredClip c) {
        String url = c.audioPath().startsWith(ListeningPracticeService.PENDING_AUDIO) ? null
                : storage.signedUrl(StoragePort.LISTENING_AUDIO_BUCKET, c.audioPath(), urlTtl());
        return new ClipDetail(c.clipId(), c.title(), c.topic(), c.cefrLevel(), c.orderIndex(), c.status(),
                c.durationSec(), c.ttsModel(), c.voices(),
                c.transcript().stream().map(l -> new LineDraft(null, l.speaker(), l.en(), l.vi())).toList(),
                c.questions().stream().map(q -> new QuestionDetail(q.questionId(), q.type(), q.text(), q.options(),
                        q.answer(), q.explanation(), q.evidenceLine(), q.status())).toList(),
                url, AudioFingerprint.of(spec(c)), c.retiredAt(), ClipVersion.of(c));
    }

    /** Nhật ký BR-35: nội dung bài (không có URL ký tạm). */
    private static Map<String, Object> auditView(ClipDetail d) {
        Map<String, Object> view = new HashMap<>();
        view.put("title", d.title());
        view.put("topic", d.topic());
        view.put("cefrLevel", d.cefrLevel());
        view.put("orderIndex", d.orderIndex());
        view.put("voices", d.voices());
        view.put("lines", d.lines());
        view.put("questions", d.questions());
        view.put("durationSec", d.durationSec());
        view.put("audioFingerprint", d.audioFingerprint());
        return view;
    }

    private static String previewPath(UUID clipId, String fingerprint) {
        return "clips/" + clipId + "/" + fingerprint + ".wav";
    }

    private Duration urlTtl() {
        return Duration.ofSeconds(settings.requiredInt(ListeningPracticeService.AUDIO_URL_TTL_SETTING));
    }
}
