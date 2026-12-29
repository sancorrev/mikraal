"use client";

import type { BlockId } from "@/lib/health/blocks";
import { readBlock } from "@/lib/health/describe";
import type { HealthContent, HealthField } from "@/lib/health/types";
import { Facts } from "../Facts";
import { useTexts } from "../Texts";
import { BlockValue } from "./BlockValue";

interface HealthSheetProps {
  content: HealthContent;
  fields: readonly HealthField[];
  blocks: readonly BlockId[];
}

/** The record as it is read, with nothing to compare. */
export function HealthSheet({ content, fields, blocks }: HealthSheetProps) {
  const t = useTexts();
  return (
    <Facts
      facts={blocks.map((id) => {
        const block = readBlock(t, content, id, fields);
        return { id, label: block.label, value: <BlockValue block={block} /> };
      })}
    />
  );
}
