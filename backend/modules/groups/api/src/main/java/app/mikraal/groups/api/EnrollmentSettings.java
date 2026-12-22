package app.mikraal.groups.api;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Package 04. Enrollment settings of the active group. Group coordinator only. */
public interface EnrollmentSettings {

    record GroupLink(String code, String url, Instant createdAt) {
    }

    record Settings(boolean verified, String visibility, boolean enrollmentOpen, boolean askSchool, GroupLink link,
                   List<EnrollmentManagement.Occupancy> sections, PublicGroups.PublicProfile preview) {
    }

    record Capacity(UUID sectionId, Integer capacity) {
    }

    Settings view();

    /** {@code askSchool} null keeps it as it was (package 08). */
    Settings change(String visibility, boolean enrollmentOpen, Boolean askSchool, List<Capacity> capacities);

    Settings renewLink();
}
