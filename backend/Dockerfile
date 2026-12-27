# syntax=docker/dockerfile:1
# Build từ gốc repo vì cần cả db/migrations:
#   docker build -f backend/Dockerfile -t pela-backend .

FROM eclipse-temurin:21-jdk AS build
WORKDIR /workspace/backend
# Tải thư viện ở lớp riêng: chỉ chạy lại khi file build đổi
COPY backend/gradlew backend/settings.gradle.kts backend/build.gradle.kts backend/gradle.properties ./
COPY backend/gradle gradle
RUN ./gradlew --no-daemon dependencies --configuration runtimeClasspath > /dev/null
COPY backend/src/main src/main
# Test chạy ở CI, không chạy khi đóng gói
RUN ./gradlew --no-daemon bootJar \
    && java -Djarmode=tools -jar build/libs/*-SNAPSHOT.jar extract --layers --launcher --destination build/layers

FROM eclipse-temurin:21-jre
RUN groupadd --system --gid 10001 pela \
    && useradd --system --uid 10001 --gid pela --no-create-home --shell /usr/sbin/nologin pela
WORKDIR /app
COPY --from=build /workspace/backend/build/layers/dependencies/ ./
COPY --from=build /workspace/backend/build/layers/spring-boot-loader/ ./
COPY --from=build /workspace/backend/build/layers/snapshot-dependencies/ ./
COPY --from=build /workspace/backend/build/layers/application/ ./
COPY db/migrations db/migrations
ENV SPRING_PROFILES_ACTIVE=prod \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError"
USER 10001:10001
EXPOSE 8080
# Lần đầu có thể lâu vì Flyway chạy migration
HEALTHCHECK --interval=30s --timeout=5s --start-period=90s --retries=3 \
    CMD ["bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/${PORT:-8080} && printf 'GET /actuator/health/liveness HTTP/1.0\\r\\nHost: localhost\\r\\n\\r\\n' >&3 && head -1 <&3 | grep -q ' 200 '"]
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
