import { useCallback, useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "./lib/supabase";
import ConfirmActionDialog from "./ConfirmActionDialog";

type DriveAccount = {
  id: string; drive_email: string; display_name: string | null;
  storage_limit_bytes: number | null; storage_usage_bytes: number | null;
  enabled: boolean; status: string; priority: number;
  last_checked_at: string | null; last_error: string | null;
};
type ApiResult = { success?: boolean; error?: string; message?: string; configured?: boolean; redirectUri?: string; authUrl?: string; accounts?: DriveAccount[]; stats?: {drive_objects:number;legacy_supabase_objects:number;unlinked_drive_objects:number;unlinked_legacy_objects:number;active_upload_sessions:number;post_media_public:boolean;legacy_avatar_profiles:number} };

const panel: CSSProperties = { border: "1px solid var(--border,#e5e7eb)", borderRadius: 16, padding: 15, background: "var(--surface,#fff)", boxShadow: "0 8px 22px rgba(15,23,42,.06)" };
const button: React.CSSProperties = { border: "1px solid var(--border,#d0d5dd)", borderRadius: 10, padding: "9px 12px", background: "var(--surface,#fff)", color: "inherit", cursor: "pointer", fontWeight: 700 };
const formatBytes = (value: number | null) => value === null ? "তথ্য পাওয়া যায়নি" : value >= 1024 ** 3 ? (value / 1024 ** 3).toFixed(2) + " GB" : (value / 1024 ** 2).toFixed(1) + " MB";

export default function StorageManagerPanel({ onNotice }: { onNotice: (message: string) => void }) {
  const [accounts, setAccounts] = useState<DriveAccount[]>([]);
  const [configured, setConfigured] = useState(false);
  const [redirectUri, setRedirectUri] = useState("");
  const [stats, setStats] = useState<ApiResult["stats"]>(undefined);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [disconnecting, setDisconnecting] = useState<DriveAccount | null>(null);
  const [secureLegacyDialog, setSecureLegacyDialog] = useState(false);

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
    setStats(result.stats);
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

  return <section className="julm-storage-panel" style={{ display: "grid", gap: 13 }}>
    <header style={{ ...panel, color: "#fff", background: "linear-gradient(125deg,#0f172a,#1e40af 65%,#4338ca)", border: 0 }}>
      <div style={{ fontSize: 11, letterSpacing: 1, fontWeight: 800, opacity: .85 }}>JUSTICE ULM · STORAGE CONTROL</div>
      <h2 style={{ margin: "8px 0 5px", fontSize: 23 }}>Multi-Drive Storage Pool</h2>
      <p style={{ margin: 0, fontSize: 13, opacity: .9 }}>সংযুক্ত Drive, quota ও upload status</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
        <button style={{ ...button, background: "#fff", color: "#172554", borderColor: "#fff" }} disabled={!configured || !!busy} onClick={() => void action("oauth_start")}>＋ Google Drive যুক্ত করুন</button>
        <button style={{ ...button, background: "rgba(255,255,255,.12)", color: "#fff", borderColor: "rgba(255,255,255,.35)" }} disabled={loading || !!busy} onClick={() => void load()}>↻ Refresh</button>
      </div>
    </header>

    {stats && <div style={{ display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:9 }}>
      {[
        ["Google Drive files",stats.drive_objects],
        ["Legacy Supabase files",stats.legacy_supabase_objects],
        ["Unlinked Drive files",stats.unlinked_drive_objects],
        ["Unlinked legacy files",stats.unlinked_legacy_objects],
        ["Active upload sessions",stats.active_upload_sessions],
        ["Legacy avatar references",stats.legacy_avatar_profiles],
      ].map(([label,value])=><div key={String(label)} style={{...panel,padding:12}}>
        <div style={{fontSize:11,color:"var(--muted,#667085)"}}>{label}</div>
        <div style={{fontSize:23,fontWeight:850,marginTop:3}}>{Number(value).toLocaleString()}</div>
      </div>)}
    </div>}
    {stats && <div style={{...panel,borderColor:stats.post_media_public?"#f0c36d":"#86efac",background:stats.post_media_public?"rgba(245,158,11,.07)":"rgba(22,163,74,.06)"}}>
      <div style={{display:"flex",gap:10,alignItems:"center",justifyContent:"space-between",flexWrap:"wrap"}}>
        <div><b>Legacy post-media bucket: {stats.post_media_public?"Public":"Private"}</b>
          <p style={{fontSize:13,lineHeight:1.6,margin:"6px 0 0"}}>{stats.post_media_public?"Private bucket-এ রূপান্তরের আগে পুরোনো Profile Avatar কপি এবং সব পুরোনো পোস্টের secure media mapping যাচাই হবে।":"পুরোনো post-media এখন Private। পোস্ট ও Admin media access short-lived secure ticket দিয়ে হবে।"}</p>
        </div>
        {stats.post_media_public&&<button style={{...button,background:"#b42318",color:"#fff",borderColor:"#b42318"}} disabled={!!busy||loading||window.location.hostname!=="justice-ulm.vercel.app"} onClick={()=>setSecureLegacyDialog(true)}>Secure legacy media</button>}
      </div>
    </div>}

    <div style={{...panel,borderColor:"#f0c36d",background:"rgba(245,158,11,.06)"}}>
      <b>Google OAuth stability check</b>
      <p style={{fontSize:12,lineHeight:1.6,margin:"6px 0 0"}}>Google Cloud OAuth Consent Screen যদি External / Testing অবস্থায় থাকে, Drive scope-সহ refresh token ৭ দিনে মেয়াদ শেষ হতে পারে। দীর্ঘমেয়াদি ব্যবহারের আগে Google Auth Platform-এ Publishing Status এবং প্রয়োজনীয় verification সম্পন্ন করুন; প্রয়োজনে Drive account পুনরায় Connect করতে হবে।</p>
    </div>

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
      <p style={{ margin: "6px 0", fontSize: 13, lineHeight: 1.55 }}>Public, Followers ও Private পোস্ট এবং Reels Google Drive pool-এ যায়। Drive upload ব্যর্থ হলে আপলোড বন্ধ থাকে, Supabase fallback হয় না।</p>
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
          <button style={{ ...button, color: "#b42318" }} disabled={!!busy} onClick={() => setDisconnecting(account)}>Disconnect</button>
        </div>
      </article>;
    })}

    <ConfirmActionDialog
      open={secureLegacyDialog}
      title="পুরোনো Post Media Private করবেন?"
      description="প্রথমে post-media-তে থাকা Profile Avatar profile-avatars-এ কপি হবে। সব পুরোনো পোস্টের secure media mapping যাচাই সফল হলেই Bucket Private হবে। Public direct URL বন্ধ হবে; অ্যাপের Feed, Creator এবং Admin media link secure ticket ব্যবহার করবে। নিশ্চিত করতে MAKE PRIVATE লিখুন।"
      requireText="MAKE PRIVATE"
      confirmLabel="Secure media"
      busy={!!busy}
      onCancel={()=>setSecureLegacyDialog(false)}
      onConfirm={()=>{setSecureLegacyDialog(false);void action("secure_legacy_post_media")}}
    />
    <ConfirmActionDialog
      open={!!disconnecting}
      title="Google Drive বিচ্ছিন্ন করবেন?"
      description="এই Drive account আর upload pool-এ ব্যবহার হবে না। Drive-এ আগে সংরক্ষিত ফাইল মুছে ফেলা হবে না। নিশ্চিত করতে DISCONNECT লিখুন।"
      requireText="DISCONNECT"
      confirmLabel="বিচ্ছিন্ন করুন"
      onCancel={() => setDisconnecting(null)}
      onConfirm={() => { const account = disconnecting; setDisconnecting(null); if (account) void action("remove", { accountId: account.id }); }}
    />
  </section>;
}
