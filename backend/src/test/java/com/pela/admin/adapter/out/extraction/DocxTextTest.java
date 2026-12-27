package com.pela.admin.adapter.out.extraction;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pela.admin.application.port.out.ContentExtractionPort.UnreadableFileException;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.Test;

class DocxTextTest {

    static byte[] docx(String documentXml) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            zip.putNextEntry(new ZipEntry("[Content_Types].xml"));
            zip.write("<Types/>".getBytes(StandardCharsets.UTF_8));
            zip.closeEntry();
            if (documentXml != null) {
                zip.putNextEntry(new ZipEntry("word/document.xml"));
                zip.write(documentXml.getBytes(StandardCharsets.UTF_8));
                zip.closeEntry();
            }
        }
        return out.toByteArray();
    }

    static String document(String body) {
        return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body>"
                + body + "</w:body></w:document>";
    }

    @Test
    void joinsRunsOfAParagraphAndPutsEachParagraphOnItsOwnLine() throws IOException {
        byte[] file = docx(document("""
                <w:p><w:r><w:t>Task 1:</w:t></w:r><w:r><w:t xml:space="preserve"> Write an email</w:t></w:r>\
                <w:r><w:t> to a friend.</w:t></w:r></w:p>\
                <w:p><w:r><w:t>Level:</w:t><w:tab/><w:t>A2</w:t></w:r></w:p>\
                <w:p/>\
                <w:p><w:r><w:t>Line one</w:t><w:br/><w:t>line two</w:t></w:r></w:p>"""));

        assertThat(DocxText.extract(file)).isEqualTo("Task 1: Write an email to a friend.\nLevel:\tA2\n\nLine one\nline two");
    }

    @Test
    void zipWithoutDocumentXmlIsNotADocx() throws IOException {
        assertThatThrownBy(() -> DocxText.extract(docx(null))).isInstanceOf(UnreadableFileException.class);
    }

    @Test
    void refusesDoctypeSoExternalEntitiesCannotBeRead() throws IOException {
        String xxe = "<?xml version=\"1.0\"?><!DOCTYPE d [<!ENTITY x SYSTEM \"file:///etc/passwd\">]>"
                + "<w:document xmlns:w=\"http://schemas.openxmlformats.org/wordprocessingml/2006/main\"><w:body>"
                + "<w:p><w:r><w:t>&x;</w:t></w:r></w:p></w:body></w:document>";

        assertThatThrownBy(() -> DocxText.extract(docx(xxe))).isInstanceOf(UnreadableFileException.class);
    }
}
