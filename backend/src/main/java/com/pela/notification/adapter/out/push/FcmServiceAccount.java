package com.pela.notification.adapter.out.push;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.Base64;

/** Service account của Firebase, đọc từ tệp JSON tải ở Firebase Console. Không ghi nội dung tệp ra log hay lỗi. */
record FcmServiceAccount(String projectId, String clientEmail, PrivateKey privateKey, URI tokenUri) {

    static FcmServiceAccount load(Path file, ObjectMapper json) {
        try {
            JsonNode root = json.readTree(Files.readAllBytes(file));
            String pem = required(root, "private_key").replaceAll("-----(BEGIN|END) PRIVATE KEY-----", "")
                    .replaceAll("\\s", "");
            PrivateKey key = KeyFactory.getInstance("RSA")
                    .generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(pem)));
            return new FcmServiceAccount(required(root, "project_id"), required(root, "client_email"), key,
                    URI.create(required(root, "token_uri")));
        } catch (IOException | GeneralSecurityException | IllegalArgumentException e) {
            // Không gắn nguyên nhân: thông báo của Jackson/Base64 có thể trích một đoạn khoá
            throw new IllegalStateException("Firebase service account file is missing or invalid ("
                    + e.getClass().getSimpleName() + ")");
        }
    }

    private static String required(JsonNode root, String field) {
        String value = root.path(field).asText("");
        if (value.isBlank()) {
            throw new IllegalArgumentException("missing " + field);
        }
        return value;
    }

    @Override
    public String toString() {
        return "FcmServiceAccount[projectId=" + projectId + "]";
    }
}
