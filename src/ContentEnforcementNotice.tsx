import { useEffect, useState } from "react";
import { AlertTriangle, ShieldAlert, ExternalLink } from "lucide-react";
import { supabase } from "./lib/supabase";

type EnforcementEvent = {
  id: string;
  event_type: "warning" | "copyright_strike";
  reason: string;
  evidence_url: string | null;
  created_at: string;
};

export default function ContentEnforcementNotice({ userId }: { userId?: string | null }) {
  const [events, setEvents] = useState<EnforcementEvent[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!supabase || !userId) { setEvents([]); return; }
      setLoading(true);
      const { data, error } = await supabase
        .from("content_enforcement_events")
        .select("id,event_type,reason,evidence_url,created_at")
        .eq("user_id", userId)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(25);
      if (active) {
        if (!error) setEvents((data || []) as EnforcementEvent[]);
        setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [userId]);

  if (!userId || loading || events.length === 0) return null;
  const strikes = events.filter(event => event.event_type === "copyright_strike").length;
  return <section aria-label="Account content enforcement notices" style={{
    maxWidth: 1180, margin: "12px auto", padding: "0 14px", color: "var(--text,#172033)"
  }}>
    <div style={{
      border: "1px solid rgba(220,38,38,.24)", borderRadius: 18, padding: 14,
      background: "linear-gradient(135deg,rgba(254,242,242,.98),rgba(255,247,237,.96))",
      boxShadow: "0 10px 26px rgba(127,29,29,.08),inset 0 1px 0 rgba(255,255,255,.9)"
    }}>
      <div style={{display:"flex",alignItems:"center",gap:9,flexWrap:"wrap"}}>
        <ShieldAlert size={19} color="#b42318"/>
        <b style={{fontSize:15}}>Account Standing & Content Notices</b>
        <span style={{marginLeft:"auto",fontSize:12,fontWeight:800,color:"#991b1b"}}>{strikes} Copyright Strike · {events.length-strikes} Warning</span>
      </div>
      <div style={{display:"grid",gap:8,marginTop:10}}>
        {events.map(event=><article key={event.id} style={{
          background:"rgba(255,255,255,.8)",border:"1px solid rgba(148,163,184,.22)",
          borderRadius:12,padding:10,display:"grid",gap:5
        }}>
          <div style={{display:"flex",alignItems:"center",gap:7}}>
            <AlertTriangle size={15} color={event.event_type==="copyright_strike"?"#b42318":"#b45309"}/>
            <b style={{fontSize:13}}>{event.event_type==="copyright_strike"?"Copyright Strike":"Policy Warning"}</b>
            <small style={{marginLeft:"auto",color:"#64748b"}}>{new Date(event.created_at).toLocaleString()}</small>
          </div>
          <p style={{margin:0,fontSize:13,lineHeight:1.6,overflowWrap:"anywhere"}}>{event.reason}</p>
          {event.evidence_url&&<a href={event.evidence_url} target="_blank" rel="noreferrer" style={{display:"inline-flex",alignItems:"center",gap:5,fontSize:12,color:"#1d4ed8"}}>Evidence / Reference <ExternalLink size={12}/></a>}
        </article>)}
      </div>
      <small style={{display:"block",marginTop:9,color:"#7f1d1d",lineHeight:1.5}}>এই নোটিশগুলো Admin পর্যালোচনার ভিত্তিতে রেকর্ড করা হয়েছে। ভুল সিদ্ধান্ত মনে হলে Help & Support-এর মাধ্যমে আপিল করুন।</small>
    </div>
  </section>;
}
