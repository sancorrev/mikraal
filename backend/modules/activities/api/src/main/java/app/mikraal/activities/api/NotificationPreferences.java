package app.mikraal.activities.api;

import java.util.List;

/**
 * Package 11. By which channels the context's account wants each type of notification. The account's, not a group's.
 * It decides nothing about what the app shows, nor about who receives notices (the {@code notices} right).
 */
public interface NotificationPreferences {

    /** @param canSilence whether both channels can be off */
    record Preference(String type, boolean push, boolean email, boolean canSilence) {
    }

    record Choice(String type, Boolean push, Boolean email) {
    }

    /** Every type, in a fixed order; without a choice saved, both channels. */
    List<Preference> mine();

    /** Saves the types given, all or none, and leaves the others as they were. */
    List<Preference> change(List<Choice> choices);
}
