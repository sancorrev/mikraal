package app.mikraal.app.bff.kraal;

import app.mikraal.groups.api.KraalWorkspace;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Package 01, kraal web: what its frame needs (group, open round, the person's roles and the destinations they can open).
 * It only adapts: what is open is decided in the module. Kraal API types of its own.
 */
@RestController
class WorkspaceController {

    record WorkspaceGroup(UUID id, String name, String timeZone) {
    }

    record WorkspaceRound(UUID id, String name) {
    }

    record WorkspaceSection(UUID id, String name, String type) {
    }

    record WorkspaceRole(String role, WorkspaceSection section) {
    }

    record Workspace(WorkspaceGroup group, WorkspaceRound round, List<WorkspaceRole> roles, List<String> destinations) {
    }

    private final KraalWorkspace workspace;

    WorkspaceController(KraalWorkspace workspace) {
        this.workspace = workspace;
    }

    @GetMapping(path = "/v1/kraal/workspace", produces = "application/json")
    Workspace workspace() {
        KraalWorkspace.Workspace w = workspace.current();
        return new Workspace(new WorkspaceGroup(w.groupId(), w.groupName(), w.timeZone().getId()),
                w.openRound() == null ? null : new WorkspaceRound(w.openRound().id(), w.openRound().name()),
                w.roles().stream().map(r -> new WorkspaceRole(r.role(), r.section() == null ? null
                        : new WorkspaceSection(r.section().id(), r.section().name(), r.section().type()))).toList(),
                w.destinations());
    }
}
