package com.pela.admin.adapter.out.extraction;

import com.pela.admin.application.port.out.ContentExtractionPort.UnreadableFileException;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import javax.xml.XMLConstants;
import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;

/**
 * Tách chữ của .docx chỉ bằng JDK (java.util.zip + StAX), không dùng thư viện Office: đọc {@code word/document.xml},
 * lấy chữ của các {@code w:t}, mỗi {@code w:p} là một dòng; {@code w:tab} thành tab, {@code w:br}/{@code w:cr} xuống
 * dòng. Chặn XXE (không DTD, không entity ngoài) và zip bomb (giới hạn kích thước sau giải nén).
 */
final class DocxText {

    static final String W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    static final String DOCUMENT_ENTRY = "word/document.xml";
    /** Giới hạn word/document.xml sau giải nén. */
    static final long MAX_XML_BYTES = 50L * 1024 * 1024;

    private DocxText() {
    }

    static String extract(byte[] docx) {
        byte[] xml = documentXml(docx);
        try {
            return paragraphs(xml);
        } catch (XMLStreamException e) {
            throw new UnreadableFileException("word/document.xml is not valid XML", e);
        }
    }

    private static byte[] documentXml(byte[] docx) {
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(docx))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                if (DOCUMENT_ENTRY.equals(entry.getName())) {
                    return readLimited(zip);
                }
            }
        } catch (IOException e) {
            throw new UnreadableFileException("File is not a readable .docx", e);
        }
        throw new UnreadableFileException("Zip file has no " + DOCUMENT_ENTRY + " (not a .docx)", null);
    }

    private static byte[] readLimited(InputStream in) throws IOException {
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        long total = 0;
        int n;
        while ((n = in.read(buffer)) > 0) {
            total += n;
            if (total > MAX_XML_BYTES) {
                throw new UnreadableFileException("word/document.xml is too large", null);
            }
            out.write(buffer, 0, n);
        }
        return out.toByteArray();
    }

    private static String paragraphs(byte[] xml) throws XMLStreamException {
        XMLInputFactory factory = XMLInputFactory.newFactory();
        factory.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        factory.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
        factory.setProperty(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        factory.setProperty(XMLInputFactory.IS_NAMESPACE_AWARE, true);
        XMLStreamReader reader = factory.createXMLStreamReader(new ByteArrayInputStream(xml));
        StringBuilder text = new StringBuilder();
        StringBuilder paragraph = new StringBuilder();
        boolean inText = false;
        try {
            while (reader.hasNext()) {
                int event = reader.next();
                if (event == XMLStreamConstants.START_ELEMENT && W_NS.equals(reader.getNamespaceURI())) {
                    switch (reader.getLocalName()) {
                        case "t" -> inText = true;
                        case "tab" -> paragraph.append('\t');
                        case "br", "cr" -> paragraph.append('\n');
                        default -> {
                        }
                    }
                } else if (event == XMLStreamConstants.END_ELEMENT && W_NS.equals(reader.getNamespaceURI())) {
                    if ("t".equals(reader.getLocalName())) {
                        inText = false;
                    } else if ("p".equals(reader.getLocalName())) {
                        text.append(paragraph.toString().stripTrailing()).append('\n');
                        paragraph.setLength(0);
                    }
                } else if (inText && (event == XMLStreamConstants.CHARACTERS || event == XMLStreamConstants.CDATA)) {
                    paragraph.append(reader.getText());
                }
            }
        } finally {
            reader.close();
        }
        if (!paragraph.isEmpty()) {
            text.append(paragraph);
        }
        return text.toString().strip();
    }
}
