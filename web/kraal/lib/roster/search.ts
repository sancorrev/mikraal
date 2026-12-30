import { isFound } from "../search";

/** Whether somebody is the one looked for, by any of their names. */
export const isNamed = ({ name, surnames }: { name: string; surnames: string }, written: string) => isFound(`${name} ${surnames}`, written);
