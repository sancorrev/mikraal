package app.mikraal.app;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** mikraal backend: a modular monolith with two APIs, /v1/family and /v1/kraal. */
@SpringBootApplication(scanBasePackages = "app.mikraal")
public class MikraalApplication {

    public static void main(String[] args) {
        SpringApplication.run(MikraalApplication.class, args);
    }
}
