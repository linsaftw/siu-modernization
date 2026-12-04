# syntax=docker/dockerfile:1
# Backend: Java 25 (Temurin 25.0.5.1+2, Ubuntu noble). Both base images are pinned by digest.
# Build context is backend/ (see backend/.dockerignore).

FROM eclipse-temurin:25.0.5.1_2-jdk-noble@sha256:847485bed395e7159821278f62e75615f5ecb3b963d81f39c0cb768af7d96215 AS build
WORKDIR /workspace
COPY mvnw pom.xml ./
COPY .mvn .mvn
RUN chmod +x mvnw && ./mvnw -B -q dependency:go-offline
COPY src src
# Tests run in `make verify` / CI, not during the image build.
RUN ./mvnw -B -q -DskipTests package \
 && cp target/*-SNAPSHOT.jar /workspace/app.jar

FROM eclipse-temurin:25.0.5.1_2-jre-noble@sha256:04c0a4b8142d7076cdf29a1620086935887ecb45568a24fb881234863a94ef7a AS runtime

RUN groupadd --system --gid 10001 app \
 && useradd --system --uid 10001 --gid app --home-dir /app --shell /usr/sbin/nologin app

WORKDIR /app
COPY --from=build --chown=app:app /workspace/app.jar /app/app.jar

ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError -Dfile.encoding=UTF-8 -Duser.timezone=UTC" \
    SERVER_PORT=8080 \
    LOGGING_STRUCTURED_FORMAT_CONSOLE=ecs

USER app:app
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
