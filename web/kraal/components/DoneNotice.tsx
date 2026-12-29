import { Notice } from "./Notice";

/** What has just been done. It is always there, so that screen readers notice when it is filled; empty, it takes no room. */
export function DoneNotice({ text }: { text: string | undefined }) {
  return (
    <div role="status" className="empty:absolute">
      {text && (
        <Notice tone="settled">
          <p>{text}</p>
        </Notice>
      )}
    </div>
  );
}
