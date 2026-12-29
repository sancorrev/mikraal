import { api } from "../api";
import { apiWorkspaceSource } from "./api-source";
import type { WorkspaceSource } from "./types";

export type { Entry, GroupChoice, Summary, Workspace, WorkspaceSource } from "./types";

/** The source of this build. In local builds the same requests may go to the fake server: see lib/config.ts. */
export const workspaceSource: WorkspaceSource = apiWorkspaceSource(api);
