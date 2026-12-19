package app.mikraal.platform.seed;

/**
 * Part of the seed a module loads. Only runs with {@code make seed} (local profile with
 * {@code mikraal.seed.enabled=true}). Must be idempotent: running it twice leaves the same result.
 */
public interface Seeder {

    /** Execution order: first the data others depend on (groups before access). */
    int order();

    void seed(Seed seed);
}
