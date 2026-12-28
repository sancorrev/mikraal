import { api } from "../api";
import { FAKE_DATA } from "../config";
import { withFakeGaps } from "../fake/workspace";
import { apiWorkspaceSource } from "./api-source";
import type { WorkspaceSource } from "./types";

export type { Summary, Workspace, WorkspaceSource } from "./types";

const source = apiWorkspaceSource(api);

/** The source of this build. In local builds, what the contract still lacks is filled in with invented data. */
export const workspaceSource: WorkspaceSource = FAKE_DATA ? withFakeGaps(source) : source;
