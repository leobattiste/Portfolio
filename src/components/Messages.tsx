import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { site } from "@/lib/site";
import { sendMessage } from "@/lib/backend";
import { Avatar } from "./Layout";
import { Icon, ArrowUp02Icon, Mail01Icon, InstagramIcon, Tick02Icon } from "./Icon";

type Step = "name" | "email" | "message" | "sending" | "sent" | "failed";
type Bubble = { from: "leo" | "you"; text: string; status?: string };

const opening: Bubble[] = [
  { from: "leo", text: `Hi, I’m ${site.name.split(" ")[0]}.` },
  {
    from: "leo",
    text: "Tell me what you’re working on, ask a question, or just say hi. I reply by email.",
  },
  { from: "leo", text: "First, what’s your name?" },
];
const suggestions = ["I’m hiring", "Let’s work together", "Just saying hi"];
const placeholder: Record<string, string> = {
  name: "Your name",
  email: "you@example.com",
  message: "Message",
};
const validEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

export function Messages() {
  const [thread, setThread] = useState<Bubble[]>(opening);
  const [step, setStep] = useState<Step>("name");
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState("");
  const [trap, setTrap] = useState("");
  const answers = useRef({ name: "", email: "", message: "" });
  const field = useRef<HTMLTextAreaElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const started = useRef(false);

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
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [draft]);

  const say = (...bubbles: Bubble[]) => setThread((t) => [...t, ...bubbles]);

  async function deliver() {
    setStep("sending");
    try {
      if (!trap) await sendMessage(answers.current);
      setThread((t) =>
        t.map((b, i) => (i === t.length - 1 ? { ...b, status: "Delivered" } : b)),
      );
      say({
        from: "leo",
        text: `Thanks, ${answers.current.name}. It’s in my inbox, and I’ll write back to ${answers.current.email}.`,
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
    if (step === "name") {
      answers.current.name = value.slice(0, 120);
      say(
        { from: "you", text: value },
        { from: "leo", text: `Nice to meet you, ${value}. What’s your email, so I can write back?` },
      );
      setStep("email");
    } else if (step === "email") {
      if (!validEmail(value)) return setProblem("That email doesn’t look right. Check it and try again.");
      answers.current.email = value.slice(0, 200);
      say({ from: "you", text: value }, { from: "leo", text: "Got it. What would you like to say?" });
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
    answers.current = { name: "", email: "", message: "" };
    setThread(opening);
    setStep("name");
    setDraft("");
    setProblem("");
  }

  const writing = step === "name" || step === "email" || step === "message";
  return (
    <div className="dm">
      <header className="dm-head">
        <Avatar size={56} ring />
        <h1>{site.name}</h1>
        <p>{site.role}, replies by email</p>
      </header>
      <div className="thread" role="log" aria-live="polite" aria-label="Conversation">
        {thread.map((b, i) => (
          <div key={i} className={`bubble-row from-${b.from}`}>
            <p className="bubble">{b.text}</p>
            {b.status ? (
              <span className="bubble-status">
                {b.status === "Delivered" ? <Icon icon={Tick02Icon} size={14} /> : null}
                {b.status}
              </span>
            ) : null}
          </div>
        ))}
        {step === "sending" ? (
          <div className="bubble-row from-leo">
            <p className="bubble typing" aria-label="Sending">
              <i />
              <i />
              <i />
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
        {step === "message" && !draft ? (
          <div className="suggestions" role="group" aria-label="Suggestions">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                className="tag-chip glass"
                onClick={() => {
                  setDraft(s + ". ");
                  field.current?.focus();
                }}
              >
                {s}
              </button>
            ))}
          </div>
        ) : null}
        {problem ? (
          <p className="dm-problem" role="alert">
            {problem}
          </p>
        ) : null}
        <form className="composer glass" onSubmit={submit}>
          <label className="sr-only" htmlFor="composer-input">
            {step === "email" ? "Your email" : step === "name" ? "Your name" : "Message"}
          </label>
          <textarea
            id="composer-input"
            ref={field}
            rows={1}
            value={draft}
            disabled={!writing}
            placeholder={writing ? placeholder[step] : "Message sent"}
            autoComplete={step === "name" ? "name" : step === "email" ? "email" : "off"}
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
        <p className="dm-alt">
          <a href={`mailto:${site.email}`}>
            <Icon icon={Mail01Icon} size={16} />
            {site.email}
          </a>
          {site.instagram ? (
            <a href={site.instagram} target="_blank" rel="noopener noreferrer">
              <Icon icon={InstagramIcon} size={16} />
              Instagram
            </a>
          ) : null}
        </p>
      </div>
    </div>
  );
}
