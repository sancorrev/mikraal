"use client";

import { useState } from "react";
import { decide } from "@/lib/requests/overtaken";

/** The answers that need a dialog first. */
type Asked = "adjust" | "reject";

interface AnswersOptions {
  /** How it is now, if somebody got there first. */
  whatHappened: () => Promise<string>;
  onSettled: (text: string) => void;
}

/** What answering a request shares, whatever it is about: one dialog at a time, and somebody may get there first. */
export function useAnswers({ whatHappened, onSettled }: AnswersOptions) {
  const [asking, setAsking] = useState<Asked>();
  return {
    ask: setAsking,
    /** Sends an answer. `done` is what is said when it ends well. */
    async send(act: () => Promise<unknown>, done: string) {
      await decide(act, whatHappened);
      onSettled(done);
    },
    dialog: (answer: Asked) => ({
      isOpen: asking === answer,
      onOpenChange: (isOpen: boolean) => setAsking(isOpen ? answer : undefined),
      onOvertaken: onSettled,
    }),
  };
}
