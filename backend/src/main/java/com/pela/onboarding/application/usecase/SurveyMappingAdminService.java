package com.pela.onboarding.application.usecase;

import com.pela.onboarding.application.port.in.SurveyMappingAdminUseCase;
import com.pela.onboarding.application.port.out.SurveyPort;
import com.pela.onboarding.application.port.out.SurveyPort.NewRule;
import com.pela.onboarding.domain.SurveyMappingRules;
import com.pela.shared.application.port.out.AdminAuditPort;
import com.pela.shared.application.port.out.IdGeneratorPort;
import com.pela.shared.application.port.out.TransactionPort;
import com.pela.shared.domain.exception.ValidationFailedException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

@Service
public class SurveyMappingAdminService implements SurveyMappingAdminUseCase {

    private final SurveyPort survey;
    private final AdminAuditPort audit;
    private final TransactionPort tx;
    private final IdGeneratorPort ids;

    public SurveyMappingAdminService(SurveyPort survey, AdminAuditPort audit, TransactionPort tx,
            IdGeneratorPort ids) {
        this.survey = survey;
        this.audit = audit;
        this.tx = tx;
        this.ids = ids;
    }

    @Override
    public MappingView view() {
        List<QuestionView> questions = survey.activeQuestions().stream()
                .map(q -> new QuestionView(q.questionId(), q.field().key(), q.text(),
                        q.options().stream().map(o -> new Option(o.key(), o.text())).toList(), q.maxChoices()))
                .toList();
        List<RuleView> rules = survey.activeRuleRows().stream()
                .map(r -> new RuleView(r.ruleId(), r.pattern(), r.cefrLevel(), r.priority())).toList();
        return new MappingView(questions, rules);
    }

    @Override
    public MappingView replace(UUID adminId, List<RuleInput> rules) {
        List<SurveyMappingRules.Rule> input = rules == null ? List.of()
                : rules.stream().map(r -> new SurveyMappingRules.Rule(r == null ? null : r.pattern(),
                        r == null ? null : r.cefrLevel())).toList();
        var issues = SurveyMappingRules.validate(input, survey.activeQuestions(), MAX_RULES);
        if (!issues.isEmpty()) {
            throw new ValidationFailedException("VALIDATION_FAILED", "Survey mapping is invalid", issues.stream()
                    .map(i -> {
                        Map<String, Object> m = new LinkedHashMap<>();
                        m.put("index", i.index());
                        m.put("field", i.field());
                        m.put("code", i.code());
                        return m;
                    }).toList());
        }
        return tx.inTransaction(() -> {
            List<RuleView> before = view().rules();
            List<NewRule> fresh = new ArrayList<>();
            for (int i = 0; i < input.size(); i++) {
                var r = input.get(i);
                fresh.add(new NewRule(ids.newId(), r.pattern() == null ? Map.of() : r.pattern(), r.cefrLevel(),
                        i + 1));
            }
            survey.replaceRules(fresh);
            MappingView after = view();
            Map<String, Object> detail = new LinkedHashMap<>();
            detail.put("before", before.stream().map(SurveyMappingAdminService::snapshot).toList());
            detail.put("after", after.rules().stream().map(SurveyMappingAdminService::snapshot).toList());
            audit.record(adminId, "survey_mapping.update", "survey_level_rule", null, detail);
            return after;
        });
    }

    private static Map<String, Object> snapshot(RuleView r) {
        return Map.of("pattern", r.pattern(), "cefrLevel", r.cefrLevel());
    }
}
