package com.pela.platform.adapter.out.supabase;

import com.fasterxml.jackson.databind.JsonNode;
import com.pela.shared.application.port.out.StoragePort;
import java.net.URI;
import java.time.Duration;
import java.util.Arrays;
import java.util.Map;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriUtils;

/**
 * Supabase Storage qua REST ({@code /storage/v1}) bằng service role key — key chỉ nằm ở backend (AGENTS mục 7).
 * Không log nội dung file hay URL ký.
 */
public class SupabaseStorageRestAdapter implements StoragePort {

    private static final com.fasterxml.jackson.databind.ObjectMapper JSON =
            new com.fasterxml.jackson.databind.ObjectMapper();

    private final RestClient client;
    private final String storageBaseUrl;
    private final String serviceRoleKey;

    public SupabaseStorageRestAdapter(RestClient client, String supabaseUrl, String serviceRoleKey) {
        this.client = client;
        this.storageBaseUrl = supabaseUrl + "/storage/v1";
        this.serviceRoleKey = serviceRoleKey;
    }

    @Override
    public void upload(String bucket, String path, byte[] content, String contentType) {
        call("upload", () -> client.post().uri(objectUri(bucket, path))
                .headers(this::auth)
                .header("x-upsert", "true")
                .contentType(MediaType.parseMediaType(contentType))
                .body(content)
                .retrieve().onStatus(HttpStatusCode::isError, (req, res) -> {
                    throw failure("upload", res.getStatusCode());
                })
                .toBodilessEntity());
    }

    @Override
    public byte[] download(String bucket, String path) {
        return call("download", () -> client.get().uri(objectUri(bucket, path))
                .headers(this::auth)
                .retrieve().onStatus(HttpStatusCode::isError, (req, res) -> {
                    if (objectMissing(res.getStatusCode().value(), res.getBody().readAllBytes())) {
                        throw new ObjectNotFoundException("Storage object not found");
                    }
                    throw failure("download", res.getStatusCode());
                })
                .body(byte[].class));
    }

    @Override
    public void copy(String fromBucket, String fromPath, String toBucket, String toPath) {
        // Storage API không ghi đè khi copy: xoá đích trước (không có thì bỏ qua)
        delete(toBucket, toPath);
        call("copy", () -> client.post().uri(URI.create(storageBaseUrl + "/object/copy"))
                .headers(this::auth)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("bucketId", fromBucket, "sourceKey", fromPath, "destinationBucket", toBucket,
                        "destinationKey", toPath))
                .retrieve().onStatus(HttpStatusCode::isError, (req, res) -> {
                    throw failure("copy", res.getStatusCode());
                })
                .toBodilessEntity());
    }

    @Override
    public void delete(String bucket, String path) {
        call("delete", () -> client.method(org.springframework.http.HttpMethod.DELETE)
                .uri(URI.create(storageBaseUrl + "/object/" + encodeSegment(bucket)))
                .headers(this::auth)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("prefixes", new String[] {path}))
                .retrieve().onStatus(HttpStatusCode::isError, (req, res) -> {
                    throw failure("delete", res.getStatusCode());
                })
                .toBodilessEntity());
    }

    /** Storage API {@code POST /object/list/{bucket}}: thư mục con trả về có {@code id = null}, bị bỏ qua. */
    @Override
    public java.util.List<String> list(String bucket, String folder) {
        String prefix = folder.endsWith("/") ? folder.substring(0, folder.length() - 1) : folder;
        java.util.List<String> paths = new java.util.ArrayList<>();
        int page = 1000;
        for (int offset = 0; ; offset += page) {
            int from = offset;
            JsonNode body = call("list", () -> client.post()
                    .uri(URI.create(storageBaseUrl + "/object/list/" + encodeSegment(bucket)))
                    .headers(this::auth)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("prefix", prefix, "limit", page, "offset", from))
                    .retrieve().onStatus(HttpStatusCode::isError, (req, res) -> {
                        throw failure("list", res.getStatusCode());
                    })
                    .body(JsonNode.class));
            int count = 0;
            if (body != null && body.isArray()) {
                for (JsonNode item : body) {
                    count++;
                    if (item.hasNonNull("id") && item.hasNonNull("name")) {
                        paths.add(prefix + "/" + item.get("name").asText());
                    }
                }
            }
            if (count < page) {
                return paths;
            }
        }
    }

    @Override
    public String signedUploadUrl(String bucket, String path) {
        JsonNode body = call("sign upload", () -> client.post()
                .uri(URI.create(storageBaseUrl + "/object/upload/sign/" + encodeSegment(bucket) + "/"
                        + encodePath(path)))
                .headers(this::auth)
                .retrieve().onStatus(HttpStatusCode::isError, (req, res) -> {
                    throw failure("sign upload", res.getStatusCode());
                })
                .body(JsonNode.class));
        String signed = body == null ? "" : body.path("url").asText("");
        if (signed.isEmpty()) {
            throw new StorageException("Storage upload sign returned no URL", null);
        }
        return signed.startsWith("http") ? signed : storageBaseUrl + (signed.startsWith("/") ? "" : "/") + signed;
    }

    @Override
    public String publicUrl(String bucket, String path) {
        return storageBaseUrl + "/object/public/" + encodeSegment(bucket) + "/" + encodePath(path);
    }

    @Override
    public String signedUrl(String bucket, String path, Duration ttl) {
        JsonNode body = call("sign", () -> client.post()
                .uri(URI.create(storageBaseUrl + "/object/sign/" + encodeSegment(bucket) + "/" + encodePath(path)))
                .headers(this::auth)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("expiresIn", Math.max(1, ttl.toSeconds())))
                .retrieve().onStatus(HttpStatusCode::isError, (req, res) -> {
                    throw failure("sign", res.getStatusCode());
                })
                .body(JsonNode.class));
        String signed = body == null ? "" : body.path("signedURL").asText("");
        if (signed.isEmpty()) {
            throw new StorageException("Storage sign returned no URL", null);
        }
        // signedURL là đường dẫn tương đối dạng /object/sign/<bucket>/<path>?token=...
        return signed.startsWith("http") ? signed : storageBaseUrl + (signed.startsWith("/") ? "" : "/") + signed;
    }

    /** Storage API {@code POST /object/sign/{bucket}}: trả [{path, signedURL, error}]. */
    @Override
    public Map<String, String> signedUrls(String bucket, java.util.Collection<String> paths, Duration ttl) {
        if (paths.isEmpty()) {
            return Map.of();
        }
        JsonNode body = call("sign", () -> client.post()
                .uri(URI.create(storageBaseUrl + "/object/sign/" + encodeSegment(bucket)))
                .headers(this::auth)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("expiresIn", Math.max(1, ttl.toSeconds()), "paths", java.util.List.copyOf(paths)))
                .retrieve().onStatus(HttpStatusCode::isError, (req, res) -> {
                    throw failure("sign", res.getStatusCode());
                })
                .body(JsonNode.class));
        Map<String, String> urls = new java.util.HashMap<>();
        if (body != null && body.isArray()) {
            for (JsonNode item : body) {
                String signed = item.path("signedURL").asText("");
                if (item.hasNonNull("path") && item.hasNonNull("signedURL") && !signed.isEmpty()) {
                    urls.put(item.get("path").asText(), signed.startsWith("http") ? signed
                            : storageBaseUrl + (signed.startsWith("/") ? "" : "/") + signed);
                }
            }
        }
        return urls;
    }

    boolean configured() {
        return !serviceRoleKey.isEmpty() && storageBaseUrl.startsWith("http");
    }

    /** Storage API {@code GET /bucket}: tên bucket → công khai hay không. */
    Map<String, Boolean> bucketVisibility() {
        JsonNode body = call("list buckets", () -> client.get().uri(URI.create(storageBaseUrl + "/bucket"))
                .headers(this::auth)
                .retrieve().onStatus(HttpStatusCode::isError, (req, res) -> {
                    throw failure("list buckets", res.getStatusCode());
                })
                .body(JsonNode.class));
        Map<String, Boolean> buckets = new java.util.HashMap<>();
        if (body != null && body.isArray()) {
            body.forEach(b -> buckets.put(b.path("id").asText(), b.path("public").asBoolean()));
        }
        return buckets;
    }

    private URI objectUri(String bucket, String path) {
        return URI.create(storageBaseUrl + "/object/" + encodeSegment(bucket) + "/" + encodePath(path));
    }

    /** Giống Admin API của Auth: secret key mới gửi ở apikey; service_role JWT kiểu cũ gửi thêm Bearer. */
    private void auth(HttpHeaders headers) {
        if (serviceRoleKey.isEmpty()) {
            throw new StorageException("SUPABASE_SERVICE_ROLE_KEY is not configured", null);
        }
        headers.set("apikey", serviceRoleKey);
        if (serviceRoleKey.startsWith("eyJ")) {
            headers.setBearerAuth(serviceRoleKey);
        }
    }

    private static <T> T call(String operation, Supplier<T> request) {
        try {
            return request.get();
        } catch (StorageException e) {
            throw e;
        } catch (RestClientException e) {
            throw new StorageException("Storage " + operation + " failed: " + e.getClass().getSimpleName(), e);
        }
    }

    /**
     * Storage báo thiếu tệp bằng HTTP 404, hoặc HTTP 400 kèm {@code "statusCode":"404"} trong body. Thiếu bucket cũng có
     * dạng này nhưng là lỗi cấu hình, không phải lỗi của người gửi.
     */
    private static boolean objectMissing(int status, byte[] body) {
        if (status != 404 && status != 400) {
            return false;
        }
        JsonNode error;
        try {
            error = JSON.readTree(body);
        } catch (java.io.IOException e) {
            return false;
        }
        String text = (error.path("error").asText("") + " " + error.path("message").asText("") + " "
                + error.path("code").asText("")).toLowerCase(java.util.Locale.ROOT);
        return !text.contains("bucket") && (status == 404 || "404".equals(error.path("statusCode").asText("")));
    }

    private static StorageException failure(String operation, HttpStatusCode status) {
        return new StorageException("Storage " + operation + " failed with HTTP " + status.value(), null);
    }

    private static String encodePath(String path) {
        return Arrays.stream(path.split("/")).map(SupabaseStorageRestAdapter::encodeSegment)
                .collect(Collectors.joining("/"));
    }

    private static String encodeSegment(String segment) {
        return UriUtils.encodePathSegment(segment, java.nio.charset.StandardCharsets.UTF_8);
    }
}
