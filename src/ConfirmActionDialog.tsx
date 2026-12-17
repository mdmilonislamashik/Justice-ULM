import { useEffect, useRef, useState } from "react";

type Props = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  requireText?: string;
  busy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
};

export default function ConfirmActionDialog({
  open, title, description, confirmLabel = "নিশ্চিত করুন",
  cancelLabel = "বাতিল", requireText, busy = false, onConfirm, onCancel
}: Props) {
  const [typed, setTyped] = useState("");
  const confirmRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) { setTyped(""); return; }
    const timer = window.setTimeout(() => (requireText ? inputRef.current : confirmRef.current)?.focus(), 30);
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) { onCancel(); return; }
      if (event.key === "Tab") {
        const items = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), [tabindex]:not([tabindex="-1"])') || []);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => { window.clearTimeout(timer); window.removeEventListener("keydown", handleKey); };
  }, [open, busy, onCancel, requireText]);
  if (!open) return null;
  const allowed = !requireText || typed.trim() === requireText;
  return <div className="julm-confirm-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onCancel(); }}>
    <section ref={dialogRef} className="julm-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="julm-confirm-title" aria-describedby="julm-confirm-description">
      <div className="julm-confirm-icon" aria-hidden="true">!</div>
      <div className="julm-confirm-kicker">JUSTICE ULM · SECURITY CHECK</div>
      <h2 id="julm-confirm-title">{title}</h2>
      <p id="julm-confirm-description">{description}</p>
      {requireText && <label className="julm-confirm-phrase">
        <span>নিশ্চিত করতে <b>{requireText}</b> লিখুন</span>
        <input ref={inputRef} autoComplete="off" aria-label={"নিশ্চিতকরণ শব্দ " + requireText} value={typed} onChange={event => setTyped(event.target.value)} disabled={busy} />
      </label>}
      <div className="julm-confirm-actions">
        <button type="button" className="julm-confirm-cancel" onClick={onCancel} disabled={busy}>{cancelLabel}</button>
        <button ref={confirmRef} type="button" className="julm-confirm-danger" onClick={() => { if (allowed && !busy) void onConfirm(); }} disabled={!allowed || busy}>
          {busy ? "অপেক্ষা করুন…" : confirmLabel}
        </button>
      </div>
    </section>
  </div>;
}
