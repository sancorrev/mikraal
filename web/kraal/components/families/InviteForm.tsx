"use client";

import { useRef, useState } from "react";
import { invitations } from "@/lib/families";
import { EMAIL_LENGTH, INVITE_AT_MOST, isEmail, repeatedEmails } from "@/lib/families/inviting";
import type { AppPerson } from "@/lib/families/people";
import { decide } from "@/lib/requests/overtaken";
import { uuidv7 } from "@/lib/uuid";
import { CheckboxRow } from "../CheckboxRow";
import { Notice } from "../Notice";
import { CannotDo } from "../review/CannotDo";
import { DecisionForm } from "../review/DecisionForm";
import { TextField } from "../TextField";
import { useTexts } from "../Texts";


/** Whom to invite, with what helps to check the address. */
export interface Invitee extends Pick<AppPerson, "id" | "name" | "surnames"> {
  /** The names of whose record they will see. With nobody, only their own. */
  sees: readonly string[];
  /** Where the last one was sent. */
  email?: string;
  /** It has one that is still open. */
  isInvited: boolean;
}

interface InviteFormProps {
  people: readonly Invitee[];
  /** How many of the chosen ones have an account already. */
  skipped?: number;
  onDone: (text: string) => void;
  /** What is on screen is no longer how things are. */
  onOvertaken: () => void;
}

/** The server says it with general codes: they have an account already, or are nobody's guardian any more. */
const NOT_INVITABLE: ReadonlySet<string> = new Set(["conflict", "not-found"]);
const fullName = ({ name, surnames }: Pick<Invitee, "name" | "surnames">) => `${name} ${surnames}`;

/** Who is invited and to which address, all in view, and a box to say it has been checked. */
export function InviteForm({ people, skipped = 0, onDone, onOvertaken }: InviteFormProps) {
  const t = useTexts();
  const [first] = people;
  if (!first) return <CannotDo title={t("invite.open")} text={t("invite.nobody")} />;
  if (people.length > INVITE_AT_MOST) return <CannotDo title={t("invite.open")} text={t("invite.tooMany", { max: INVITE_AT_MOST })} />;
  return <Addresses people={people} first={first} skipped={skipped} onDone={onDone} onOvertaken={onOvertaken} />;
}

function Addresses({ people, first, skipped, onDone, onOvertaken }: Required<InviteFormProps> & { first: Invitee }) {
  const t = useTexts();
  const [emails, setEmails] = useState<Readonly<Record<string, string>>>(() => Object.fromEntries(people.map(({ id, email = "" }) => [id, email])));
  const [isChecked, setIsChecked] = useState(false);
  const [isTried, setIsTried] = useState(false);
  const fields = useRef<HTMLDivElement>(null);
  // For each person and address: the server answers a repeated id with the first address it had.
  const ids = useRef(new Map<string, string>());
  const isOne = people.length === 1;
  const name = fullName(first);
  const written = (id: string) => (emails[id] ?? "").trim();
  const isRepeated = repeatedEmails(Object.values(emails)).length > 0;

  function idOf(personId: string) {
    const key = `${personId} ${written(personId).toLowerCase()}`;
    const id = ids.current.get(key) ?? uuidv7();
    ids.current.set(key, id);
    return id;
  }

  function send() {
    const wrong = people.findIndex(({ id }) => !isEmail(written(id)));
    if (wrong >= 0 || isRepeated || !isChecked) {
      setIsTried(true);
      const target = wrong >= 0 ? fields.current?.querySelectorAll<HTMLElement>("[data-slot=input]")[wrong] : fields.current?.querySelector<HTMLElement>(isRepeated ? "[data-slot=input]" : "[role=checkbox]");
      target?.focus();
      return;
    }
    return decide(
      () => invitations.invite(people.map(({ id }) => ({ id: idOf(id), personId: id, email: written(id) }))),
      async () => t(isOne ? "invite.conflict.one" : "invite.conflict.many", { name }),
      NOT_INVITABLE,
    );
  }

  return (
    <DecisionForm
      title={t(isOne ? "invite.title.one" : "invite.title.many", { name, count: people.length })}
      description={t("invite.text")}
      confirmLabel={t(isOne ? "invite.confirm.one" : "invite.confirm.many", { count: people.length })}
      onConfirm={send}
      onDone={() => onDone(t(isOne ? "invite.done.one" : "invite.done.many", { name, count: people.length }))}
      onOvertaken={onOvertaken}
    >
      <Notice tone="attention">
        <p>{t(people.every(({ sees }) => sees.length === 0) ? "invite.access.own" : "invite.access")}</p>
      </Notice>
      {skipped > 0 && <p>{t(skipped === 1 ? "invite.skipped.one" : "invite.skipped.many", { count: skipped })}</p>}
      <div ref={fields} className="flex flex-col gap-4">
        {people.map((person) => (
          <Address
            key={person.id}
            person={person}
            value={emails[person.id] ?? ""}
            isInvalid={isTried && !isEmail(written(person.id))}
            onChange={(value) => {
              setEmails((before) => ({ ...before, [person.id]: value }));
              // Another address has to be checked again.
              setIsChecked(false);
            }}
          />
        ))}
        {isRepeated && <p role="alert" className="text-small-strong">{t("invite.repeated")}</p>}
        <CheckboxRow
          label={t(isOne ? "invite.checked.one" : "invite.checked.many")}
          isChecked={isChecked}
          isInvalid={isTried && !isChecked}
          describedBy={isTried && !isChecked ? "invite-unchecked" : undefined}
          onChange={setIsChecked}
        />
        {isTried && !isChecked && <p id="invite-unchecked" role="alert" className="text-small-strong">{t("invite.unchecked")}</p>}
      </div>
    </DecisionForm>
  );
}

function Address({ person, value, isInvalid, onChange }: { person: Invitee; value: string; isInvalid: boolean; onChange: (value: string) => void }) {
  const t = useTexts();
  const helpId = `invite-${person.id}`;
  const help = [
    person.sees.length > 0 && t("invite.of", { names: person.sees.join(", ") }),
    person.isInvited && t("invite.previous"),
  ].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-2">
      <TextField
        type="email"
        label={t("invite.email", { name: fullName(person) })}
        value={value}
        maxLength={EMAIL_LENGTH}
        isRequired
        isInvalid={isInvalid}
        describedBy={helpId}
        onChange={onChange}
      />
      <div id={helpId} className="text-small">
        {isInvalid && <p className="text-small-strong">{t("invite.missing")}</p>}
        <p className="text-ink-soft">{help}</p>
      </div>
    </div>
  );
}
