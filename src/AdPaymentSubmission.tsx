import { useEffect, useState } from "react";
import { CreditCard, Send } from "lucide-react";
import { supabase } from "./lib/supabase";

type Props = {
  campaignId: string;
  amount: number;
  onSubmitted: () => void;
  onNotice: (message: string) => void;
};

export default function AdPaymentSubmission({ campaignId, amount, onSubmitted, onNotice }: Props) {
  const [method, setMethod] = useState("bkash");
  const [reference, setReference] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [instructionsLoading, setInstructionsLoading] = useState(true);

  useEffect(() => {
    let live = true;
    if (!supabase) { setInstructionsLoading(false); return; }
    void supabase.functions.invoke("ads-api", { body: { action: "payment_instructions" } })
      .then(({ data, error }) => { if (live) setInstructions(!error && data?.success ? String(data.instructions || "") : ""); })
      .finally(() => { if (live) setInstructionsLoading(false); });
    return () => { live = false; };
  }, []);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!supabase || busy) return;
    if (!instructions.trim()) { onNotice("Admin এখনো বিজ্ঞাপনের পেমেন্ট নির্দেশনা সেট করেননি।"); return; }
    if (proofUrl.trim()) {
      try { const u = new URL(proofUrl); if (u.protocol !== "https:") throw new Error("invalid"); }
      catch { onNotice("পেমেন্ট প্রমাণের লিংকটি সঠিক HTTPS URL হতে হবে।"); return; }
    }
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("ads-api", {
      body: { action: "submit_payment", campaign_id: campaignId, amount, method, reference: reference.trim(), proof_url: proofUrl.trim() || null },
    });
    setBusy(false);
    if (error || !data?.success) { onNotice(data?.error || error?.message || "পেমেন্ট তথ্য জমা দেওয়া যায়নি।"); return; }
    onNotice("পেমেন্ট তথ্য Admin যাচাইয়ের জন্য জমা হয়েছে। যাচাই শেষ না হওয়া পর্যন্ত বিজ্ঞাপন চালু হবে না।");
    onSubmitted();
  }

  return <form className="adcenter-payment-form" onSubmit={submit}>
    <style>{`
      .adcenter-payment-form{display:grid;gap:9px;margin-top:13px;padding:13px;border:1px solid rgba(99,102,241,.22);border-radius:13px;background:var(--surface-secondary,#f5f7ff)}
      .adcenter-payment-form h5{display:flex;align-items:center;gap:7px;margin:0;font-size:13px}
      .adcenter-payment-form p{margin:0;color:var(--muted,#64748b);font-size:12px;line-height:1.55}
      .adcenter-payment-form label{display:grid;gap:5px;font-size:12px;font-weight:700}
      .adcenter-payment-form input,.adcenter-payment-form select{width:100%;box-sizing:border-box;min-width:0;padding:10px;border:1px solid var(--border,#cbd5e1);border-radius:9px;background:var(--surface,#fff);color:var(--text,#172033);font:inherit}
      .adcenter-payment-form button{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:40px;padding:9px 12px;border:0;border-radius:10px;background:linear-gradient(135deg,#4f46e5,#2563eb);color:white;font-weight:800;cursor:pointer}
      .adcenter-payment-instructions{display:grid;gap:5px;padding:11px;border:1px solid var(--border,#cbd5e1);border-radius:10px;background:var(--surface,#fff);font-size:12px;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere}.adcenter-payment-instructions span{color:var(--muted,#475569)}
      .adcenter-payment-form button:disabled{opacity:.6;cursor:wait}
    `}</style>
    <h5><CreditCard size={15}/> পেমেন্ট যাচাইয়ের তথ্য</h5>
    <p>Admin-এর দেওয়া পেমেন্ট নির্দেশনা অনুযায়ী টাকা পাঠানোর পর Transaction ID দিন। এটি এখন ম্যানুয়াল যাচাই, অনলাইন গেটওয়ে নয়।</p>
    <div className="adcenter-payment-instructions" aria-live="polite"><b>অফিসিয়াল পেমেন্ট নির্দেশনা</b><span>{instructionsLoading ? "নির্দেশনা লোড হচ্ছে…" : instructions || "Admin এখনো পেমেন্ট গ্রহণের অ্যাকাউন্ট/নির্দেশনা সেট করেননি। পেমেন্ট পাঠাবেন না।"}</span></div>
    <div className="adcenter-form-grid">
      <label>পেমেন্ট পদ্ধতি<select value={method} onChange={e=>setMethod(e.target.value)}><option value="bkash">বিকাশ</option><option value="nagad">নগদ</option><option value="rocket">রকেট</option><option value="bank">ব্যাংক</option></select></label>
      <label>পরিশোধের পরিমাণ (BDT)<input value={Number(amount).toLocaleString("en-BD")} readOnly/></label>
    </div>
    <label>Transaction ID / Reference<input required minLength={4} maxLength={120} value={reference} onChange={e=>setReference(e.target.value)} placeholder="পেমেন্টের Transaction ID"/></label>
    <label>পেমেন্ট প্রমাণের HTTPS লিংক (ঐচ্ছিক)<input type="url" value={proofUrl} onChange={e=>setProofUrl(e.target.value)} placeholder="https://..."/></label>
    <button type="submit" disabled={busy || instructionsLoading || !instructions.trim()}><Send size={14}/>{busy?"জমা হচ্ছে…":"পেমেন্ট যাচাইয়ের জন্য জমা দিন"}</button>
  </form>;
}
