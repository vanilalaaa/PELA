package com.pela.shared.domain.text;

import java.text.Normalizer;
import java.util.Locale;

/**
 * Chuẩn hoá chuỗi tìm kiếm tiếng Việt: bỏ dấu, đ → d, chữ thường. {@link #FROM}/{@link #TO} dùng được với hàm
 * {@code translate()} của PostgreSQL để so khớp cùng một quy tắc mà không cần extension unaccent.
 */
public final class SearchText {

    private static final String[][] GROUPS = {
        {"a", "áàảãạăắằẳẵặâấầẩẫậÁÀẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬ"},
        {"d", "đĐ"},
        {"e", "éèẻẽẹêếềểễệÉÈẺẼẸÊẾỀỂỄỆ"},
        {"i", "íìỉĩịÍÌỈĨỊ"},
        {"o", "óòỏõọôốồổỗộơớờởỡợÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢ"},
        {"u", "úùủũụưứừửữựÚÙỦŨỤƯỨỪỬỮỰ"},
        {"y", "ýỳỷỹỵÝỲỶỸỴ"},
    };

    /** Ký tự có dấu (thường và hoa). */
    public static final String FROM;
    /** Ký tự không dấu tương ứng, cùng độ dài với {@link #FROM}. */
    public static final String TO;

    static {
        StringBuilder from = new StringBuilder();
        StringBuilder to = new StringBuilder();
        for (String[] g : GROUPS) {
            from.append(g[1]);
            to.append(g[0].repeat(g[1].length()));
        }
        FROM = from.toString();
        TO = to.toString();
    }

    private SearchText() {
    }

    public static String normalize(String raw) {
        if (raw == null) {
            return "";
        }
        String s = Normalizer.normalize(raw, Normalizer.Form.NFC).trim().replaceAll("\\s+", " ");
        StringBuilder out = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            int idx = FROM.indexOf(c);
            out.append(idx >= 0 ? TO.charAt(idx) : c);
        }
        return out.toString().toLowerCase(Locale.ROOT);
    }
}
