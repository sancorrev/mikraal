# Imagen del backend para el entorno local. El jar se construye antes en el host (make arriba).
FROM eclipse-temurin:21-jre
RUN useradd --system --no-create-home mikraal
COPY app/build/libs/mikraal-backend.jar /app/mikraal-backend.jar
USER mikraal
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/mikraal-backend.jar"]
