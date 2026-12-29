"use client";

import { useCallback } from "react";
import { choicesOf } from "@/lib/choices";
import { documentTypes } from "@/lib/document-types";
import { roster } from "@/lib/roster";
import { useResource } from "@/lib/use-resource";

/** The sections of the roster: the contract gives no other list of them that everybody here can ask for. */
export const loadSections = async (signal: AbortSignal) => choicesOf((await roster.members(signal)).map(({ section }) => section));

export const useTypes = () =>
  useResource(
    useCallback(async (signal: AbortSignal) => {
      const [types, sections] = await Promise.all([documentTypes.list(signal), loadSections(signal)]);
      return { types, sections };
    }, []),
  );

/** One type, with its published texts if it is one to be signed. */
export const useType = (id: string) =>
  useResource(
    useCallback(
      async (signal: AbortSignal) => {
        const [type, sections] = await Promise.all([documentTypes.one(id, signal), loadSections(signal)]);
        const versions = type.documentClass === "read-and-sign" ? await documentTypes.versions(id, signal) : [];
        return { type, sections, versions };
      },
      [id],
    ),
  );
