import { useState } from "react";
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

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!supabase || busy) return;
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
    <h5><CreditCard size={15}/> পেমেন্ট যাচাইয়ের তথ্য</h5>
    <p>Admin-এর দেওয়া পেমেন্ট নির্দেশনা অনুযায়ী টাকা পাঠানোর পর Transaction ID দিন। এটি এখন ম্যানুয়াল যাচাই, অনলাইন গেটওয়ে নয়।</p>
    <div className="adcenter-form-grid">
      <label>পেমেন্ট পদ্ধতি<select value={method} onChange={e=>setMethod(e.target.value)}><option value="bkash">বিকাশ</option><option value="nagad">নগদ</option><option value="rocket">রকেট</option><option value="bank">ব্যাংক</option></select></label>
      <label>পরিশোধের পরিমাণ (BDT)<input value={Number(amount).toLocaleString("en-BD")} readOnly/></label>
    </div>
    <label>Transaction ID / Reference<input required minLength={4} maxLength={120} value={reference} onChange={e=>setReference(e.target.value)} placeholder="পেমেন্টের Transaction ID"/></label>
    <label>পেমেন্ট প্রমাণের HTTPS লিংক (ঐচ্ছিক)<input type="url" value={proofUrl} onChange={e=>setProofUrl(e.target.value)} placeholder="https://..."/></label>
    <button type="submit" disabled={busy}><Send size={14}/>{busy?"জমা হচ্ছে…":"পেমেন্ট যাচাইয়ের জন্য জমা দিন"}</button>
  </form>;
}
