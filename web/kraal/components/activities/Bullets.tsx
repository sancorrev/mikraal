/** What follows from a decision, one thing each. */
export const Bullets = ({ items }: { items: readonly string[] }) => (
  <ul className="flex list-disc flex-col gap-2 pl-5">
    {items.map((text) => (
      <li key={text}>{text}</li>
    ))}
  </ul>
);
