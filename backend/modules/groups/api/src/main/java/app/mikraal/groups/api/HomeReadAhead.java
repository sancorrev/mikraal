package app.mikraal.groups.api;

/**
 * Package 09. For whoever composes the family home, before asking for its people and its areas: this module reads at once
 * what they look at first and remembers it for this request ({@code RequestMemo}). It gives nothing back and decides
 * nothing: each query then answers, and checks its permissions, as always. Without it the home says the same, only slower.
 */
public interface HomeReadAhead {

    /** Does nothing without an active group. What cannot be read is left to whoever needs it, who tells if it fails. */
    void readAhead();
}
