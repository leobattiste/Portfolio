import { useEffect, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import type { Post } from "@/types";
import { postTitle } from "@/lib/site";
import { sendMessage } from "@/lib/backend";
import { Icon, Cancel01Icon } from "./Icon";

/* Private feedback on one post. It goes to Leo's inbox, like a message from
   the Contact page; nothing is shown on the post. */
export function FeedbackSheet({ post, onClose }: { post: Post; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState("");
  const [email, setEmail] = useState("");
  const [trap, setTrap] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const title = postTitle(post);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    d.showModal();
    // With a keyboard and mouse, start in the text box. On touch screens the
    // keyboard waits until the visitor taps the field.
    if (matchMedia("(pointer: fine)").matches) field.current?.focus({ preventScroll: true });
    else d.focus({ preventScroll: true });
    // Esc closes the dialog natively; tell React so it unmounts.
    const onCancel = () => onClose();
    d.addEventListener("close", onCancel);
    return () => d.removeEventListener("close", onCancel);
  }, [onClose]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const message = text.trim();
    if (!message || state === "sending") return;
    const address = email.trim();
    setState("sending");
    try {
      if (!trap)
        await sendMessage({
          name: address.split("@")[0].slice(0, 120) || "A visitor",
          email: address,
          message,
          post: post.slug,
        });
      setState("sent");
    } catch {
      setState("error");
    }
  }

  return createPortal(
    <dialog
      ref={dialog}
      className="feedback"
      tabIndex={-1}
      aria-labelledby="feedback-title"
      // Clicks stay inside: the card behind would otherwise open the post.
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === dialog.current) dialog.current?.close();
      }}
    >
      <div className="feedback-panel">
        <div className="feedback-head">
          <h2 id="feedback-title">Feedback</h2>
          <button
            type="button"
            className="feedback-close"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
          >
            <Icon icon={Cancel01Icon} size={20} />
          </button>
        </div>
        {state === "sent" ? (
          <div className="feedback-done" role="status">
            <p className="feedback-done-title">Sent to Leo.</p>
            <p className="feedback-note">Thanks for taking the time.{email.trim() ? " If it needs a reply, it’ll come by email." : ""}</p>
            <button type="button" className="button" onClick={() => dialog.current?.close()}>
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={submit}>
            <p className="feedback-note">
              On <b>{title}</b>. Only Leo sees this; it isn’t posted.
            </p>
            <textarea
              ref={field}
              value={text}
              maxLength={4000}
              rows={5}
              placeholder="What worked, what didn’t, what you’d ask…"
              aria-label="Your feedback"
              onChange={(e) => setText(e.target.value)}
            />
            <input
              type="email"
              value={email}
              autoComplete="email"
              placeholder="Email, if you’d like a reply (optional)"
              aria-label="Your email, optional"
              onChange={(e) => setEmail(e.target.value)}
            />
            <input
              className="trap"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={trap}
              onChange={(e) => setTrap(e.target.value)}
            />
            {state === "error" ? (
              <p className="feedback-error" role="alert">
                It didn’t send. Check your connection and try again.
              </p>
            ) : null}
            <button type="submit" className="button" disabled={!text.trim() || state === "sending"}>
              {state === "sending" ? "Sending…" : "Send feedback"}
            </button>
          </form>
        )}
      </div>
    </dialog>,
    document.body,
  );
}
