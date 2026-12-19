# Backend image for the local environment. The jar is built beforehand on the host (make up).
FROM eclipse-temurin:21-jre
RUN useradd --system --no-create-home mikraal
COPY app/build/libs/mikraal-backend.jar /app/mikraal-backend.jar
USER mikraal
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/mikraal-backend.jar"]
