import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "./lib/supabase";

type DriveAccount = {
  id: string; drive_email: string; display_name: string | null;
  storage_limit_bytes: number | null; storage_usage_bytes: number | null;
  enabled: boolean; status: string; priority: number;
  last_checked_at: string | null; last_error: string | null;
};
type ApiResult = { success?: boolean; error?: string; message?: string; configured?: boolean; redirectUri?: string; authUrl?: string; accounts?: DriveAccount[] };

const panel: CSSProperties = { border: "1px solid var(--border,#e5e7eb)", borderRadius: 16, padding: 15, background: "var(--surface,#fff)", boxShadow: "0 8px 22px rgba(15,23,42,.06)" };
const button: React.CSSProperties = { border: "1px solid var(--border,#d0d5dd)", borderRadius: 10, padding: "9px 12px", background: "var(--surface,#fff)", color: "inherit", cursor: "pointer", fontWeight: 700 };
const formatBytes = (value: number | null) => value === null ? "তথ্য পাওয়া যায়নি" : value >= 1024 ** 3 ? (value / 1024 ** 3).toFixed(2) + " GB" : (value / 1024 ** 2).toFixed(1) + " MB";

export default function StorageManagerPanel({ onNotice }: { onNotice: (message: string) => void }) {
  const [accounts, setAccounts] = useState<DriveAccount[]>([]);
  const [configured, setConfigured] = useState(false);
  const [redirectUri, setRedirectUri] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!supabase) { setError("Supabase সংযোগ পাওয়া যায়নি।"); setLoading(false); return; }
    setLoading(true);
    const { data, error: invokeError } = await supabase.functions.invoke("drive-storage", { body: { action: "status" } });
    const result = data as ApiResult | null;
    if (invokeError || !result?.success) {
      setError(result?.error || invokeError?.message || "Storage status লোড করা যায়নি।");
      setLoading(false); return;
    }
    setAccounts(result.accounts || []);
    setConfigured(Boolean(result.configured));
    setRedirectUri(result.redirectUri || "");
    setError("");
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("storage_connected") === "1") {
      onNotice("Google Drive সংযুক্ত হয়েছে।");
      params.delete("storage_connected");
      const next = window.location.pathname + (params.toString() ? "?" + params.toString() : "") + window.location.hash;
      window.history.replaceState({}, "", next);
      void load();
    } else if (params.has("storage_error")) {
      onNotice("Google Drive সংযোগ ব্যর্থ: " + (params.get("storage_error") || ""));
      params.delete("storage_error");
      const next = window.location.pathname + (params.toString() ? "?" + params.toString() : "") + window.location.hash;
      window.history.replaceState({}, "", next);
    }
  }, [load, onNotice]);

  async function action(name: string, extra: Record<string, unknown> = {}) {
    if (!supabase || busy) return;
    setBusy(name); setError("");
    const { data, error: invokeError } = await supabase.functions.invoke("drive-storage", { body: { action: name, ...extra } });
    const result = data as ApiResult | null;
    setBusy("");
    if (invokeError || !result?.success) {
      const message = result?.error || invokeError?.message || "কাজটি সম্পন্ন করা যায়নি।";
      setError(message); onNotice(message); return;
    }
    if (name === "oauth_start" && result.authUrl) { window.location.assign(result.authUrl); return; }
    onNotice(result.message || "Storage আপডেট হয়েছে।");
    await load();
  }

  return <section style={{ display: "grid", gap: 13 }}>
    <header style={{ ...panel, color: "#fff", background: "linear-gradient(125deg,#0f172a,#1e40af 65%,#4338ca)", border: 0 }}>
      <div style={{ fontSize: 11, letterSpacing: 1, fontWeight: 800, opacity: .85 }}>JUSTICE ULM · STORAGE CONTROL</div>
      <h2 style={{ margin: "8px 0 5px", fontSize: 23 }}>Multi-Drive Storage Pool</h2>
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, opacity: .9 }}>একাধিক Admin-managed Google Drive এক জায়গা থেকে সংযুক্ত ও পরিচালনা করুন। সাধারণ ব্যবহারকারীদের কোনো Drive নির্বাচন করতে হবে না।</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
        <button style={{ ...button, background: "#fff", color: "#172554", borderColor: "#fff" }} disabled={!configured || !!busy} onClick={() => void action("oauth_start")}>＋ Google Drive যুক্ত করুন</button>
        <button style={{ ...button, background: "rgba(255,255,255,.12)", color: "#fff", borderColor: "rgba(255,255,255,.35)" }} disabled={loading || !!busy} onClick={() => void load()}>↻ Refresh</button>
      </div>
    </header>

    {!configured && <div style={{ ...panel, borderColor: "#f0c36d", background: "rgba(245,158,11,.08)" }}>
      <b>Google OAuth এখনো কনফিগার করা হয়নি</b>
      <p style={{ margin: "7px 0", fontSize: 13, lineHeight: 1.65 }}>Google Cloud Console-এ Drive API ও OAuth Web Client তৈরি করে Supabase Edge Function Secrets-এ নিচের মানগুলো যোগ করতে হবে:</p>
      <ul style={{ margin: "6px 0 10px", paddingLeft: 20, fontSize: 13, lineHeight: 1.8 }}>
        <li><code>GOOGLE_CLIENT_ID</code></li><li><code>GOOGLE_CLIENT_SECRET</code></li><li><code>STORAGE_TOKEN_ENCRYPTION_KEY</code> (base64-encoded 32-byte key)</li>
      </ul>
      <p style={{ margin: 0, fontSize: 12, overflowWrap: "anywhere" }}>Google OAuth Authorized redirect URI:</p>
      <code style={{ display: "block", marginTop: 5, padding: 9, borderRadius: 8, background: "rgba(15,23,42,.07)", overflowWrap: "anywhere" }}>{redirectUri || "https://eiavsgovdwhvccanxoup.supabase.co/functions/v1/drive-storage"}</code>
      <button style={{ ...button, marginTop: 9 }} onClick={() => { void navigator.clipboard?.writeText(redirectUri || "https://eiavsgovdwhvccanxoup.supabase.co/functions/v1/drive-storage"); onNotice("Redirect URI কপি করা হয়েছে।"); }}>Redirect URI কপি করুন</button>
      <p style={{ margin: "10px 0 0", fontSize: 12 }}>Client Secret বা encryption key কাউকে চ্যাটে পাঠাবেন না। শুধু Supabase Secrets-এ সংরক্ষণ করবেন।</p>
    </div>}

    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))", gap: 9 }}>
      <div style={panel}><small style={{ color: "var(--muted,#667085)" }}>সংযুক্ত Drive</small><div style={{ fontSize: 25, fontWeight: 850 }}>{accounts.length}</div></div>
      <div style={panel}><small style={{ color: "var(--muted,#667085)" }}>মোট Storage</small><div style={{ fontSize: 20, fontWeight: 850 }}>{formatBytes(accounts.reduce((n,a)=>n+(a.storage_limit_bytes||0),0))}</div></div>
      <div style={panel}><small style={{ color: "var(--muted,#667085)" }}>ব্যবহৃত Storage</small><div style={{ fontSize: 20, fontWeight: 850 }}>{formatBytes(accounts.reduce((n,a)=>n+(a.storage_usage_bytes||0),0))}</div></div>
      <div style={panel}><small style={{ color: "var(--muted,#667085)" }}>Free Space</small><div style={{ fontSize: 20, fontWeight: 850 }}>{formatBytes(accounts.reduce((n,a)=>n+Math.max(0,(a.storage_limit_bytes||0)-(a.storage_usage_bytes||0)),0))}</div></div>
      <div style={panel}><small style={{ color: "var(--muted,#667085)" }}>সক্রিয় Drive</small><div style={{ fontSize: 25, fontWeight: 850 }}>{accounts.filter(a => a.enabled && a.status === "connected").length}</div></div>
      <div style={panel}><small style={{ color: "var(--muted,#667085)" }}>পুনরায় অনুমতি প্রয়োজন</small><div style={{ fontSize: 25, fontWeight: 850 }}>{accounts.filter(a => a.status === "needs_reauth" || a.status === "error").length}</div></div>
    </div>
    <div style={{ ...panel, borderColor: "#86b7fe" }}>
      <b>Automatic Upload Routing</b>
      <p style={{ margin: "6px 0", fontSize: 13, lineHeight: 1.65 }}>সাধারণ পোস্টের সব Visibility (Public, Followers, Private) এবং Reels ভিডিও সক্রিয় Google Drive pool-এ সংরক্ষণ করা হবে। Drive সংযোগ, অনুমতি বা জায়গার সমস্যা হলে আপলোড ব্যর্থ হবে, Supabase Storage-এ স্বয়ংক্রিয় fallback হবে না। Profile photo, KYC, chat attachment ও অন্যান্য নির্দিষ্ট নথি তাদের আলাদা নিরাপদ Storage-এ থাকবে।</p>
      <div style={{ fontSize: 12, fontWeight: 800, color: accounts.some(a=>a.enabled&&a.status==="connected") ? "#15803d" : "#b45309" }}>{accounts.some(a=>a.enabled&&a.status==="connected") ? "Google Drive routing enabled · Posts + Reels · No Supabase fallback" : "Google Drive connection pending · Uploads are blocked until Drive is available"}</div>
    </div>

    {error && <div role="alert" style={{ ...panel, color: "#b42318", borderColor: "#f2b8b5" }}>{error}</div>}
    {loading ? <div style={panel}>Drive account তথ্য লোড হচ্ছে…</div> : accounts.length === 0 ? <div style={{ ...panel, textAlign: "center", padding: 25 }}>
      <div style={{ fontSize: 30 }}>☁️</div><b>এখনো কোনো Google Drive যুক্ত করা হয়নি</b><p style={{ color: "var(--muted,#667085)", fontSize: 13 }}>প্রথমে OAuth secrets সেট করুন, তারপর Google Drive যুক্ত করুন।</p>
    </div> : accounts.map(account => {
      const used = account.storage_usage_bytes || 0;
      const limit = account.storage_limit_bytes || 0;
      const percent = limit > 0 ? Math.min(100, used / limit * 100) : 0;
      return <article key={account.id} style={{ ...panel, display: "grid", gap: 9 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div><b>{account.display_name || account.drive_email}</b><div style={{ fontSize: 13, color: "var(--muted,#667085)", overflowWrap: "anywhere" }}>{account.drive_email}</div></div>
          <span style={{ fontSize: 11, fontWeight: 800, padding: "5px 9px", borderRadius: 99, background: account.status === "connected" && account.enabled ? "#dcfce7" : "#fff1d6", color: account.status === "connected" && account.enabled ? "#166534" : "#92400e" }}>{account.status === "connected" ? (account.enabled ? "সক্রিয়" : "বন্ধ") : account.status === "needs_reauth" ? "আবার অনুমতি প্রয়োজন" : account.status}</span>
        </div>
        <div style={{ fontSize: 12, color: "var(--muted,#667085)" }}>ব্যবহৃত: {formatBytes(account.storage_usage_bytes)} · মোট: {formatBytes(account.storage_limit_bytes)} · ফাঁকা: {formatBytes(account.storage_limit_bytes === null || account.storage_usage_bytes === null ? null : Math.max(0, account.storage_limit_bytes-account.storage_usage_bytes))}</div>
        <div style={{ height: 8, background: "var(--border,#e5e7eb)", borderRadius: 99, overflow: "hidden" }}><div style={{ height: "100%", width: percent + "%", background: percent > 90 ? "#dc6b36" : "#2563eb", borderRadius: 99 }} /></div>
        {account.last_error && <small style={{ color: "#b42318" }}>{account.last_error}</small>}
        <small style={{ color: "var(--muted,#667085)" }}>সর্বশেষ যাচাই: {account.last_checked_at ? new Date(account.last_checked_at).toLocaleString() : "এখনো হয়নি"}</small>
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
          <button style={button} disabled={!!busy} onClick={() => void action("refresh", { accountId: account.id })}>↻ Quota যাচাই</button>
          <button style={button} disabled={!!busy} onClick={() => void action("toggle", { accountId: account.id, enabled: !account.enabled })}>{account.enabled ? "Drive বন্ধ করুন" : "Drive চালু করুন"}</button>
          <button style={{ ...button, color: "#b42318" }} disabled={!!busy} onClick={() => { if (window.confirm("এই Drive account বিচ্ছিন্ন করবেন? Google Drive-এর পুরোনো ফাইল মুছে যাবে না।")) void action("remove", { accountId: account.id }); }}>Disconnect</button>
        </div>
      </article>;
    })}

    <div style={{ ...panel, fontSize: 12, lineHeight: 1.7, color: "var(--muted,#667085)" }}>
      <b style={{ color: "var(--text,#172033)" }}>গুরুত্বপূর্ণ অবস্থা</b>
      <p style={{ margin: "6px 0" }}>Public পোস্টের মিডিয়ার জন্য Drive pool upload routing যুক্ত হয়েছে। কোনো Drive সংযুক্ত না থাকলে বা পর্যাপ্ত জায়গা না থাকলে Supabase Storage-এ fallback হবে। Reels ও private media এখনো Supabase Storage ব্যবহার করে।</p>
      <p style={{ margin: 0 }}>Drive account বিচ্ছিন্ন করলেও সেখানে থাকা ফাইল মুছে ফেলা হয় না। ব্যবহারকারীর ব্যক্তিগত ও KYC নথি আলাদা access policy ছাড়া consumer Drive-এ সরানো হবে না।</p>
    </div>
  </section>;
}
