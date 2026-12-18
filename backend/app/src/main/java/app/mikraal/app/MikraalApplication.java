package app.mikraal.app;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** Backend de mikraal: un monolito modular con dos API, /v1/familia y /v1/kraal. */
@SpringBootApplication(scanBasePackages = "app.mikraal")
public class MikraalApplication {

    public static void main(String[] args) {
        SpringApplication.run(MikraalApplication.class, args);
    }
}
