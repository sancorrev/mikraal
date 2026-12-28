/** As GroupContext and Contexts in contracts/generated/family.yaml. */
export interface GroupContext {
  groupId: string;
  groupName: string;
  /** Guardian of some member, or an adult member managing their own record. */
  family: boolean;
  kraal: boolean;
}

export interface MyContexts {
  activeGroupId?: string;
  secondFactorActive: boolean;
  contexts: GroupContext[];
}

/** The groups the account is in and the one this session works with, which the server keeps. */
export interface Contexts {
  mine(): Promise<MyContexts>;
  /** Errors are `ApiError`: offline, server, not-linked-to-group. */
  activate(groupId: string): Promise<MyContexts>;
}
