package com.pela.platform.adapter.out.supabase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;

import com.pela.shared.application.port.out.StoragePort;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

/** Chỉ báo "không có tệp" khi Storage nói rõ; thiếu bucket, sai quyền hay lỗi máy chủ vẫn là lỗi Storage. */
class StorageDownloadErrorTest {

    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
            400 | {"statusCode":"404","error":"not_found","message":"Object not found"}      | true
            404 | {"code":"NoSuchKey","message":"The specified key does not exist"}          | true
            400 | {"statusCode":"404","error":"Bucket not found","message":"Bucket not found"} | false
            404 | {"code":"NoSuchBucket","message":"Bucket not found"}                       | false
            400 | {"statusCode":"403","error":"Unauthorized","message":"Invalid JWT"}        | false
            404 | <html>proxy</html>                                                         | false
            503 | {"message":"busy"}                                                         | false
            """)
    void onlyAMissingObjectIsReportedAsNotFound(int status, String body, boolean missing) {
        RestClient.Builder builder = RestClient.builder();
        MockRestServiceServer server = MockRestServiceServer.bindTo(builder).build();
        server.expect(requestTo("https://sb.test/storage/v1/object/b/u/a.png"))
                .andRespond(withStatus(HttpStatus.valueOf(status)).contentType(MediaType.APPLICATION_JSON).body(body));
        var storage = new SupabaseStorageRestAdapter(builder.build(), "https://sb.test", "test-key");
        Throwable error = catchThrowable(() -> storage.download("b", "u/a.png"));
        assertThat(error).isInstanceOf(StoragePort.StorageException.class);
        assertThat(error instanceof StoragePort.ObjectNotFoundException).isEqualTo(missing);
    }
}
