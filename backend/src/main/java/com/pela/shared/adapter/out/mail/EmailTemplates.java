package com.pela.shared.adapter.out.mail;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.function.UnaryOperator;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.core.io.ClassPathResource;
import org.springframework.web.util.HtmlUtils;

/**
 * Mẫu ở {@code templates/email/}: {@code {tên}.txt} (dòng đầu là tiêu đề) và {@code {tên}.html}. {@code {{biến}}} chỉ
 * được thay một lượt, nên giá trị chứa {@code {{...}}} không bị thay tiếp. Bản HTML escape mọi giá trị vì lý do khoá là
 * chữ do Admin nhập.
 */
final class EmailTemplates {

    private static final Pattern PLACEHOLDER = Pattern.compile("\\{\\{(\\w+)}}");

    record Rendered(String subject, String text, String html) {
    }

    private EmailTemplates() {
    }

    static Rendered render(String template, Map<String, String> variables) {
        String text = fill(template, read(template + ".txt"), variables, UnaryOperator.identity());
        String html = fill(template, read(template + ".html"), variables,
                v -> HtmlUtils.htmlEscape(v, StandardCharsets.UTF_8.name()));
        int nl = text.indexOf('\n');
        return new Rendered(text.substring(0, nl).trim(), text.substring(nl + 1).trim(), html);
    }

    private static String fill(String template, String raw, Map<String, String> variables, UnaryOperator<String> escape) {
        return PLACEHOLDER.matcher(raw).replaceAll(m -> {
            String value = variables.get(m.group(1));
            if (value == null) {
                throw new IllegalStateException("Email template " + template + " needs variable " + m.group(1));
            }
            return Matcher.quoteReplacement(escape.apply(value));
        });
    }

    private static String read(String file) {
        try (InputStream in = new ClassPathResource("templates/email/" + file).getInputStream()) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8).replace("\r\n", "\n");
        } catch (IOException ex) {
            throw new IllegalStateException("Missing email template: " + file, ex);
        }
    }
}
