import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { site } from "@/lib/site";
import { sendMessage } from "@/lib/backend";
import { motionReduced } from "@/lib/settings";
import { Avatar } from "./Layout";
import { Icon, ArrowUp02Icon, Tick02Icon } from "./Icon";

type Step = "email" | "message" | "sending" | "sent" | "failed";
type Bubble = { from: "leo" | "you"; text: string; status?: string };

const opening: Bubble[] = [
  {
    from: "leo",
    text: "Interested in working together, have a question, or just want to say hi? Feel free to send me a message.",
  },
  { from: "leo", text: "Let’s start with your email." },
];
const placeholder: Record<string, string> = {
  email: "you@example.com",
  message: "Message",
};
// Finds the address even when it's typed in a sentence ("it's ada@example.com").
const findEmail = (value: string) =>
  value.match(/[^\s@<>()[\]",;:]+@[^\s@<>()[\]",;:]+\.[a-z]{2,}/i)?.[0].replace(/[.]+$/, "") || "";

export function Messages() {
  const [thread, setThread] = useState<Bubble[]>(opening);
  const [step, setStep] = useState<Step>("email");
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState("");
  const [trap, setTrap] = useState("");
  const answers = useRef({ email: "", message: "" });
  const field = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const started = useRef(false);
  // The opening messages arrive one by one, with typing dots, as if just sent.
  // Before scripts run they're all there (a CSS rule only hides [data-wait] once JS is on).
  const [arrived, setArrived] = useState(0);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (motionReduced()) {
      setArrived(opening.length);
      return;
    }
    const timers = [window.setTimeout(() => setTyping(true), 350)];
    opening.forEach((_, i) =>
      timers.push(window.setTimeout(() => setArrived(i + 1), 1300 + i * 1500)),
    );
    timers.push(window.setTimeout(() => setTyping(false), 1300 + (opening.length - 1) * 1500));
    return () => timers.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    if (!started.current) {
      started.current = true;
      return;
    }
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [thread]);
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    // The email is one line, sized by the stylesheet; only the message grows.
    if (step !== "message") {
      el.style.height = "";
      return;
    }
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [draft, step]);

  const say = (...bubbles: Bubble[]) => setThread((t) => [...t, ...bubbles]);

  async function deliver() {
    setStep("sending");
    try {
      const { email, message } = answers.current;
      // The inbox lists messages by name; the part before the @ stands in for one.
      if (!trap) await sendMessage({ name: email.split("@")[0].slice(0, 120) || email, email, message });
      setThread((t) =>
        t.map((b, i) => (i === t.length - 1 ? { ...b, status: "Delivered" } : b)),
      );
      say({
        from: "leo",
        text: `Thanks! I’ll get back to you soon at ${answers.current.email}.`,
      });
      setStep("sent");
    } catch {
      setThread((t) =>
        t.map((b, i) => (i === t.length - 1 ? { ...b, status: "Not delivered" } : b)),
      );
      setStep("failed");
    }
  }

  function submit(event?: FormEvent) {
    event?.preventDefault();
    const value = draft.trim();
    setProblem("");
    if (!value) return;
    if (step === "email") {
      const email = findEmail(value);
      if (!email)
        return setProblem("That doesn’t look like an email address. Try something like you@example.com.");
      answers.current.email = email.slice(0, 200);
      say({ from: "you", text: email }, { from: "leo", text: "Got it. Now write your message and send it." });
      setStep("message");
    } else if (step === "message") {
      answers.current.message = value.slice(0, 5000);
      say({ from: "you", text: value });
      setDraft("");
      deliver();
      return;
    }
    setDraft("");
    field.current?.focus();
  }

  function key(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  }

  function restart() {
    answers.current = { email: "", message: "" };
    setThread(opening);
    setStep("email");
    setDraft("");
    setProblem("");
  }

  const writing = step === "email" || step === "message";
  return (
    <div className="dm">
      {/* Laid out like a post's byline, with the email where the date would be. */}
      <header className="dm-head">
        <Avatar size={44} />
        <div>
          <h1>{site.name}</h1>
          <a href={`mailto:${site.email}`}>{site.email}</a>
        </div>
      </header>
      <div className="thread" role="log" aria-live="polite" aria-label="Conversation">
        <p className="thread-time" data-wait={arrived ? undefined : ""}>
          Just now
        </p>
        {thread.map((b, i) => (
          <div
            key={i}
            className={`bubble-row from-${b.from}`}
            data-wait={i < opening.length && i >= arrived ? "" : undefined}
          >
            <p className="bubble">{b.text}</p>
            {b.status ? (
              <span className="bubble-status">
                {b.status === "Delivered" ? <Icon icon={Tick02Icon} size={14} /> : null}
                {b.status}
              </span>
            ) : null}
          </div>
        ))}
        {typing && arrived < opening.length ? (
          <div className="bubble-row from-leo">
            <p className="bubble typing">
              <span className="sr-only">Typing</span>
              <i aria-hidden="true" />
              <i aria-hidden="true" />
              <i aria-hidden="true" />
            </p>
          </div>
        ) : null}
        {step === "sending" ? (
          <div className="bubble-row from-leo">
            <p className="bubble typing">
              <span className="sr-only">Sending</span>
              <i aria-hidden="true" />
              <i aria-hidden="true" />
              <i aria-hidden="true" />
            </p>
          </div>
        ) : null}
        {step === "failed" ? (
          <div className="bubble-row from-leo">
            <p className="bubble">
              That didn’t go through. Try again, or email{" "}
              <a href={`mailto:${site.email}`}>{site.email}</a>.
            </p>
            <button type="button" className="pill" onClick={deliver}>
              Try again
            </button>
          </div>
        ) : null}
        {step === "sent" ? (
          <div className="bubble-row from-you">
            <button type="button" className="pill" onClick={restart}>
              Send another message
            </button>
          </div>
        ) : null}
        <div ref={end} />
      </div>
      <div className="dm-dock">
        {problem ? (
          <p className="dm-problem" role="alert">
            {problem}
          </p>
        ) : null}
        <form className={`composer glass${step === "message" ? " composer-message" : ""}`} onSubmit={submit}>
          <label className="sr-only" htmlFor="composer-input">
            {step === "email" ? "Your email" : "Message"}
          </label>
          <textarea
            id="composer-input"
            ref={field}
            rows={1}
            value={draft}
            disabled={!writing}
            placeholder={writing ? placeholder[step] : "Message sent"}
            autoComplete={step === "email" ? "email" : "off"}
            inputMode={step === "email" ? "email" : undefined}
            maxLength={step === "message" ? 5000 : 200}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={key}
          />
          <input
            className="trap"
            name="company"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={trap}
            onChange={(e) => setTrap(e.target.value)}
          />
          <button
            type="submit"
            className="send"
            aria-label="Send"
            disabled={!writing || !draft.trim()}
          >
            <Icon icon={ArrowUp02Icon} size={20} stroke={2} />
          </button>
        </form>
      </div>
    </div>
  );
}
