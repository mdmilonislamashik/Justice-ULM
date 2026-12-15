import { useCallback, useEffect, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "./lib/supabase";

type Feature = {
  feature_key: string; title: string; category: string; description: string; status: string;
  enabled: boolean; rollout_percent: number; requires_external_integration: boolean;
  dependencies: string[]; settings: Record<string, unknown>;
};
type Permission = {
  feature_key: string; role_key: string; can_view: boolean; can_use: boolean;
  can_manage_own: boolean; can_moderate: boolean;
};
type Payload = { success?: boolean; error?: string; message?: string; features?: Feature[]; permissions?: Permission[]; audit?: any[] };
const panel: CSSProperties = { background:"linear-gradient(145deg,var(--surface,#fff),color-mix(in srgb,var(--surface,#fff) 90%,#818cf8 10%))", border:"1px solid var(--border,#e5e7eb)", borderRadius:16, padding:15, boxShadow:"0 8px 22px rgba(30,41,59,.07)" };
const button: CSSProperties = { border:"1px solid rgba(99,102,241,.25)", borderRadius:10, padding:"8px 12px", background:"linear-gradient(145deg,#fff,#eef2ff)", color:"#27346b", fontWeight:750, cursor:"pointer" };
const categories: Record<string,string> = { social:"Social Features", live_communication:"Live & Communication", business_payments:"Business & Payments", security_intelligence:"Security & Intelligence", infrastructure:"Infrastructure" };
const roles = [{key:"member",label:"সাধারণ User"},{key:"creator",label:"Creator"},{key:"guest",label:"Guest"}];
const states = [{key:"planned",label:"পরিকল্পিত"},{key:"partial",label:"আংশিক"},{key:"active",label:"Active"},{key:"disabled",label:"বন্ধ"},{key:"blocked",label:"Blocked"}];

export default function FeatureManagementPanel({ onNotice }: { onNotice:(message:string)=>void }) {
  const [features,setFeatures] = useState<Feature[]>([]);
  const [permissions,setPermissions] = useState<Permission[]>([]);
  const [audit,setAudit] = useState<any[]>([]);
  const [role,setRole] = useState("member");
  const [loading,setLoading] = useState(true);
  const [busy,setBusy] = useState("");
  const [error,setError] = useState("");

  const load = useCallback(async () => {
    if (!supabase) { setError("Supabase সংযোগ পাওয়া যায়নি।"); setLoading(false); return; }
    setLoading(true);
    const {data,error:invokeError} = await supabase.functions.invoke("feature-admin-control",{body:{action:"list"}});
    const result = data as Payload | null;
    if (invokeError || !result?.success) {
      setError(result?.error || invokeError?.message || "Feature Registry লোড করা যায়নি।");
    } else {
      setFeatures(result.features || []);
      setPermissions(result.permissions || []);
      setAudit(result.audit || []);
      setError("");
    }
    setLoading(false);
  },[]);
  useEffect(()=>{ void load(); },[load]);

  const grouped = useMemo(()=>features.reduce<Record<string,Feature[]>>((acc,item)=>{
    (acc[item.category] ||= []).push(item); return acc;
  },{}),[features]);

  async function updateFeature(feature:Feature, patch:Record<string,unknown>) {
    if (!supabase || busy) return;
    setBusy(feature.feature_key); setError("");
    const {data,error:invokeError} = await supabase.functions.invoke("feature-admin-control",{body:{action:"update_feature",feature_key:feature.feature_key,patch}});
    const result = data as Payload | null;
    if (invokeError || !result?.success) {
      const message = result?.error || invokeError?.message || "পরিবর্তন সংরক্ষণ করা যায়নি।";
      setError(message); onNotice(message);
    } else {
      const saved = (result as any).feature as Feature;
      setFeatures(old=>old.map(item=>item.feature_key===saved.feature_key?saved:item));
      onNotice(result.message || "Feature configuration সংরক্ষিত হয়েছে।");
      await load();
    }
    setBusy("");
  }

  async function updatePermission(feature:Feature, permission:Permission, field:keyof Pick<Permission,"can_view"|"can_use"|"can_manage_own"|"can_moderate">, value:boolean) {
    if (!supabase || busy) return;
    const next = {...permission,[field]:value};
    if (field==="can_view" && !value) next.can_moderate=false;
    if (field==="can_use" && !value) next.can_manage_own=false;
    if (next.can_manage_own && !next.can_use) { setError("নিজস্ব ব্যবস্থাপনার অনুমতির জন্য ব্যবহার অনুমতি চালু থাকতে হবে।"); return; }
    if (next.can_moderate && !next.can_view) { setError("Moderation অনুমতির জন্য View অনুমতি চালু থাকতে হবে।"); return; }
    setBusy(feature.feature_key+":"+role); setError("");
    const {data,error:invokeError} = await supabase.functions.invoke("feature-admin-control",{body:{
      action:"update_permission",feature_key:feature.feature_key,role_key:role,
      patch:{[field]:value}
    }});
    const result = data as Payload | null;
    if (invokeError || !result?.success) {
      const message = result?.error || invokeError?.message || "Permission সংরক্ষণ করা যায়নি।";
      setError(message); onNotice(message);
    } else {
      const saved = (result as any).permission as Permission;
      setPermissions(old=>old.map(item=>item.feature_key===saved.feature_key&&item.role_key===saved.role_key?saved:item));
      onNotice(result.message || "Permission সংরক্ষণ করা হয়েছে।");
    }
    setBusy("");
  }

  const enabledCount = features.filter(f=>f.enabled).length;
  const externalCount = features.filter(f=>f.requires_external_integration).length;
  return <section style={{display:"grid",gap:13}}>
    <header style={{...panel,background:"radial-gradient(circle at 90% 0%,rgba(129,140,248,.28),transparent 36%),linear-gradient(125deg,#101a36,#243b80 58%,#312e81)",color:"#fff",border:"none"}}>
      <div style={{fontSize:11,fontWeight:850,letterSpacing:1}}>JUSTICE ULM · PLATFORM CONFIGURATION</div>
      <h2 style={{margin:"9px 0 5px",fontSize:24,color:"#fff"}}>Feature Management</h2>
      <p style={{margin:0,color:"#dbeafe",fontSize:13,lineHeight:1.6}}>২৪টি মডিউলের Status, Enable Control, Rollout এবং User Permission এক জায়গা থেকে নিয়ন্ত্রণ করুন।</p>
      <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:13}}>
        <span style={{padding:"6px 10px",borderRadius:99,background:"rgba(255,255,255,.13)",fontSize:12}}>মোট {features.length}টি</span>
        <span style={{padding:"6px 10px",borderRadius:99,background:"rgba(255,255,255,.13)",fontSize:12}}>চালু {enabledCount}টি</span>
        <span style={{padding:"6px 10px",borderRadius:99,background:"rgba(255,255,255,.13)",fontSize:12}}>External integration প্রয়োজন {externalCount}টি</span>
        <button style={{...button,marginLeft:"auto"}} onClick={()=>void load()} disabled={loading}>↻ Refresh</button>
      </div>
    </header>

    <div style={{...panel,display:"flex",gap:9,alignItems:"center",flexWrap:"wrap"}}>
      <b style={{fontSize:13}}>Permission Role:</b>
      {roles.map(item=><button key={item.key} style={{...button,background:role===item.key?"#243b80":"#fff",color:role===item.key?"#fff":"#27346b"}} onClick={()=>setRole(item.key)}>{item.label}</button>)}
      <span style={{fontSize:11,color:"var(--muted,#667085)"}}>Admin অনুমতি আলাদা server-side যাচাই হয়।</span>
    </div>

    {error&&<div role="alert" style={{...panel,borderColor:"#f2b8b5",color:"#b42318"}}>{error}</div>}
    {loading?<div style={panel}>Feature Registry লোড হচ্ছে…</div>:features.length===0?<div style={panel}>কোনো Feature Registry পাওয়া যায়নি।</div>:Object.entries(grouped).map(([category,items])=><section key={category} style={{display:"grid",gap:9}}>
      <h3 style={{margin:"8px 2px 0",fontSize:16}}>{categories[category] || category}</h3>
      {items.map(feature=>{
        const permission = permissions.find(p=>p.feature_key===feature.feature_key&&p.role_key===role) || {
          feature_key:feature.feature_key,role_key:role,can_view:false,can_use:false,can_manage_own:false,can_moderate:false
        };
        const locked = feature.requires_external_integration && feature.settings?.integration_verified !== true;
        const working = busy===feature.feature_key || busy===feature.feature_key+":"+role;
        return <article key={feature.feature_key} style={{...panel,display:"grid",gap:11,opacity:working ? 0.72 : 1}}>
          <div style={{display:"flex",gap:12,justifyContent:"space-between",alignItems:"flex-start",flexWrap:"wrap"}}>
            <div style={{flex:"1 1 230px",minWidth:0}}>
              <div style={{display:"flex",gap:7,alignItems:"center",flexWrap:"wrap"}}>
                <b>{feature.title}</b>
                <span style={{fontSize:10,fontWeight:800,padding:"4px 7px",borderRadius:99,background:feature.enabled?"#dcfce7":feature.status==="partial"?"#fff1d6":"#eef2ff",color:feature.enabled?"#166534":feature.status==="partial"?"#92400e":"#3730a3"}}>{feature.enabled?"ENABLED":feature.status.toUpperCase()}</span>
              </div>
              <p style={{fontSize:12,color:"var(--muted,#667085)",lineHeight:1.55,margin:"5px 0"}}>{feature.description}</p>
              <small style={{color:"var(--muted,#667085)"}}>Key: {feature.feature_key} · Rollout: {feature.rollout_percent}%</small>
              {feature.dependencies?.length>0&&<small style={{display:"block",marginTop:3,color:"var(--muted,#667085)"}}>Dependencies: {feature.dependencies.join(", ")}</small>}
              {feature.requires_external_integration&&<small style={{display:"block",marginTop:5,color:locked?"#b54708":"#15803d"}}>{locked?"External integration verification প্রয়োজন":"External integration verified"}</small>}
            </div>
            <label style={{display:"flex",gap:8,alignItems:"center",fontSize:12,fontWeight:800}}>
              <input type="checkbox" checked={feature.enabled} disabled={working || (locked&&!feature.enabled) || feature.status!=="active"} onChange={e=>void updateFeature(feature,{enabled:e.target.checked})}/>
              Enable
            </label>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:9}}>
            <label style={{fontSize:11,fontWeight:750}}>Feature Status
              <select value={feature.status} disabled={working} onChange={e=>void updateFeature(feature,{status:e.target.value})} style={{display:"block",width:"100%",marginTop:5,padding:9,borderRadius:9,border:"1px solid var(--border,#d0d5dd)",background:"var(--surface,#fff)",color:"inherit"}}>
                {states.map(state=><option key={state.key} value={state.key}>{state.label}</option>)}
              </select>
            </label>
            <label style={{fontSize:11,fontWeight:750}}>Rollout Percentage
              <input type="number" min={0} max={100} value={feature.rollout_percent} disabled={working} onChange={e=>setFeatures(old=>old.map(item=>item.feature_key===feature.feature_key?{...item,rollout_percent:Number(e.target.value)}:item))} onBlur={e=>void updateFeature(feature,{rollout_percent:Math.max(0,Math.min(100,Number(e.target.value)||0))})} style={{display:"block",width:"100%",boxSizing:"border-box",marginTop:5,padding:9,borderRadius:9,border:"1px solid var(--border,#d0d5dd)",background:"var(--surface,#fff)",color:"inherit"}}/>
            </label>
          </div>
          <div style={{borderTop:"1px solid var(--border,#e5e7eb)",paddingTop:10}}>
            <b style={{fontSize:12}}> {roles.find(r=>r.key===role)?.label} Permissions</b>
            <div style={{display:"flex",gap:13,flexWrap:"wrap",marginTop:8}}>
              {([
                ["can_view","View"],["can_use","Use"],["can_manage_own","Manage Own"],["can_moderate","Moderate"]
              ] as const).map(([field,label])=><label key={field} style={{display:"flex",gap:5,alignItems:"center",fontSize:11}}>
                <input type="checkbox" checked={permission[field]} disabled={working} onChange={e=>void updatePermission(feature,permission,field,e.target.checked)}/>{label}
              </label>)}
            </div>
          </div>
        </article>;
      })}
    </section>)}

    <section style={{...panel}}>
      <b>Recent Feature Audit Log</b>
      {audit.length===0?<p style={{fontSize:12,color:"var(--muted,#667085)"}}>এখনো কোনো Feature Control পরিবর্তন হয়নি।</p>:audit.slice(0,12).map(item=><div key={item.id} style={{padding:"9px 0",borderBottom:"1px solid var(--border,#e5e7eb)",fontSize:12}}>
        <b>{item.action}</b> · {item.feature_key || "—"}<small style={{display:"block",color:"var(--muted,#667085)"}}>{new Date(item.created_at).toLocaleString()}</small>
      </div>)}
    </section>
  </section>;
}
