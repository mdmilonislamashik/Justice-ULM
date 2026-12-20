import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "./lib/supabase";
import { PremiumManualPaymentAdmin } from "./PremiumManualPayments";

type UserRow = Record<string, any>;
type MembershipRow = { id: string; user_id: string; tier: string; starts_at: string; expires_at: string; status: string; granted_by: string; created_at: string; note?: string | null; profile?: { display_name?: string | null; username?: string | null; avatar_url?: string | null } | null };
const panel: CSSProperties = { background: "var(--surface,#fff)", border: "1px solid var(--border,#e5e7eb)", borderRadius: 16, padding: 15, minWidth: 0 };
const button: CSSProperties = { border: "1px solid rgba(99,102,241,.3)", borderRadius: 10, padding: "9px 13px", background: "var(--surface,#fff)", color: "inherit", cursor: "pointer", fontWeight: 750 };
const field: CSSProperties = { width: "100%", boxSizing: "border-box", padding: 11, borderRadius: 9, border: "1px solid var(--border,#d0d5dd)", background: "var(--surface,#fff)", color: "inherit" };

export default function PremiumMembershipAdmin({ users, onNotice }: { users: UserRow[]; onNotice: (message: string) => void }) {
  const [memberships, setMemberships] = useState<MembershipRow[]>([]);
  const [selectedUser, setSelectedUser] = useState("");
  const [duration, setDuration] = useState("30");
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!supabase) { setMessage("Supabase connection is unavailable."); setLoading(false); return; }
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("admin-control", { body: { action: "membership_list" } });
    if (error || !data?.success) {
      const value = data?.error || error?.message || "Could not load Premium Membership records.";
      setMessage(value); setLoading(false); return;
    }
    setMemberships(data.memberships || []);
    setMessage(""); setLoading(false);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter(user => !q || [user.display_name, user.username, user.email, user.id].some(value => String(value || "").toLowerCase().includes(q))).slice(0, 100);
  }, [users, search]);

  async function assign() {
    if (!supabase || !selectedUser || busy) return;
    setBusy(true); setMessage("");
    const { data, error } = await supabase.functions.invoke("admin-control", {
      body: { action: "membership_assign", userId: selectedUser, durationDays: Number(duration), note }
    });
    setBusy(false);
    if (error || !data?.success) {
      const value = data?.error || error?.message || "Membership could not be assigned.";
      setMessage(value); onNotice(value); return;
    }
    const value = data.message || "Premium Membership assigned.";
    setMessage(value); onNotice(value); setNote(""); await load();
  }

  async function revoke(membershipId: string) {
    if (!supabase || busy || !window.confirm("Revoke this user's Premium Membership now?")) return;
    setBusy(true); setMessage("");
    const { data, error } = await supabase.functions.invoke("admin-control", {
      body: { action: "membership_revoke", membershipId, note: "Revoked by Admin" }
    });
    setBusy(false);
    if (error || !data?.success) {
      const value = data?.error || error?.message || "Membership could not be revoked.";
      setMessage(value); onNotice(value); return;
    }
    setMessage(data.message || "Membership revoked."); onNotice(data.message || "Membership revoked."); await load();
  }

  const activeCount = memberships.filter(item => item.status === "active" && new Date(item.expires_at).getTime() > Date.now()).length;
  return <section style={{ display: "grid", gap: 13 }}>
    <div style={{ ...panel, background: "linear-gradient(130deg,#111827,#312e81)", color: "#fff", border: 0 }}>
      <div style={{ fontSize: 11, fontWeight: 850, letterSpacing: 1 }}>JUSTICE ULM · MEMBERSHIP CONTROL</div>
      <h2 style={{ margin: "8px 0 5px", fontSize: 24 }}>Premium Membership</h2>
      <p style={{ margin: 0, color: "#dbeafe", fontSize: 13, lineHeight: 1.6 }}>Grant Premium access to a member, extend an existing membership, or revoke access.</p>
      <div style={{ marginTop: 13, fontSize: 13 }}>Total records: <b>{memberships.length}</b> · Active now: <b>{activeCount}</b></div>
    </div>
    <div style={panel}>
      <h3 style={{ margin: "0 0 12px" }}>Grant / Transfer Membership</h3>
      <label style={{ display: "block", fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Find member by name, username, email, or User ID</label>
      <input style={field} value={search} onChange={event => setSearch(event.target.value)} placeholder="Search members…" />
      <label style={{ display: "block", fontSize: 13, fontWeight: 700, margin: "12px 0 6px" }}>Select member</label>
      <select style={field} value={selectedUser} onChange={event => setSelectedUser(event.target.value)}>
        <option value="">Choose a member</option>
        {filteredUsers.map(user => <option key={user.id} value={user.id}>{user.display_name || user.username || "Member"} · @{user.username || "no-username"} · {user.email || user.id}</option>)}
      </select>
      <label style={{ display: "block", fontSize: 13, fontWeight: 700, margin: "12px 0 6px" }}>Membership duration</label>
      <select style={field} value={duration} onChange={event => setDuration(event.target.value)}>
        <option value="30">30 days</option><option value="90">90 days</option><option value="180">180 days</option><option value="365">1 year</option><option value="730">2 years</option>
      </select>
      <label style={{ display: "block", fontSize: 13, fontWeight: 700, margin: "12px 0 6px" }}>Admin note (optional)</label>
      <textarea style={{ ...field, minHeight: 76, resize: "vertical" }} value={note} onChange={event => setNote(event.target.value)} placeholder="Reason or reference for granting membership" />
      <button type="button" style={{ ...button, marginTop: 12, background: "#312e81", color: "#fff", borderColor: "#312e81" }} disabled={busy || !selectedUser} onClick={() => void assign()}>{busy ? "Please wait…" : "Grant Premium Membership"}</button>
      <p style={{ margin: "9px 0 0", fontSize: 12, color: "var(--muted,#667085)", lineHeight: 1.6 }}>If the member already has an active Premium Membership, the selected days are added after its current expiry date. No payment is collected by this Admin grant.</p>
    </div>
    <PremiumManualPaymentAdmin onNotice={onNotice} />
    {message && <div role="status" style={panel}>{message}</div>}
    <div style={panel}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <h3 style={{ margin: 0 }}>Membership Records</h3>
        <button type="button" style={button} onClick={() => void load()} disabled={loading || busy}>Refresh</button>
      </div>
      {loading ? <p>Loading memberships…</p> : memberships.length ? <div style={{ display: "grid", gap: 9, marginTop: 12 }}>
        {memberships.map(item => {
          const active = item.status === "active" && new Date(item.expires_at).getTime() > Date.now();
          return <article key={item.id} style={{ border: "1px solid var(--border,#e5e7eb)", borderRadius: 12, padding: 12, display: "grid", gap: 7 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <b>{item.profile?.display_name || item.profile?.username || "Justice ULM member"}</b>
              <span style={{ fontSize: 12, fontWeight: 800, color: active ? "#067647" : item.status === "revoked" ? "#b42318" : "var(--muted,#667085)" }}>{active ? "ACTIVE" : item.status === "revoked" ? "REVOKED" : "EXPIRED"}</span>
            </div>
            <small style={{ color: "var(--muted,#667085)", overflowWrap: "anywhere" }}>@{item.profile?.username || "unknown"} · User ID: {item.user_id}</small>
            <div style={{ fontSize: 13 }}>Started: {new Date(item.starts_at).toLocaleString()}<br />Expires: {new Date(item.expires_at).toLocaleString()}</div>
            {item.note && <small>Admin note: {item.note}</small>}
            {active && <button type="button" style={{ ...button, justifySelf: "start", color: "#b42318", borderColor: "#f2b8b5" }} disabled={busy} onClick={() => void revoke(item.id)}>Revoke Membership</button>}
          </article>;
        })}
      </div> : <p style={{ color: "var(--muted,#667085)" }}>No Premium Memberships have been assigned yet.</p>}
    </div>
  </section>;
}
