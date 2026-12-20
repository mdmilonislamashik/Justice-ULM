import { useEffect, useRef, useState } from "react";
import { ExternalLink, Megaphone, ShieldCheck } from "lucide-react";
import { supabase } from "./lib/supabase";
import GoogleAdSlot from "./GoogleAdSlot";

type SponsoredAd = {
  id: string;
  title: string;
  description: string;
  creative_url: string | null;
  destination_url: string;
  placement: string;
  audience_location: string;
};

export default function SponsoredAdSlot({ userId, placement = "feed", creatorId }: { userId: string; placement?: "feed" | "stories" | "sidebar" | "reels" | "video"; creatorId?: string }) {
  const [ad, setAd] = useState<SponsoredAd | null>(null);
  const [loading, setLoading] = useState(true);
  const [failedImage, setFailedImage] = useState(false);
  const slotRef = useRef<HTMLElement | null>(null);
  const impressionSent = useRef(false);

  useEffect(() => {
    let live = true;
    impressionSent.current = false;
    setAd(null);
    setFailedImage(false);
    if (!supabase || !userId) { setLoading(false); return; }
    setLoading(true);
    void (async () => {
      const { data: membership } = await supabase.rpc("get_my_premium_membership");
      if (!live) return;
      if (membership?.is_premium === true) { setAd(null); setLoading(false); return; }
      const { data, error } = await supabase.functions.invoke("ads-api", { body: { action: "serve", placement, creator_id: creatorId || null } });
      if (!live) return;
      if (error || !data?.success) { setAd(null); return; }
      setAd((data.ads || [])[0] || null);
    })().catch(() => { if (live) setAd(null); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [userId, placement, creatorId]);

  useEffect(() => {
    if (!ad || !slotRef.current || !supabase || impressionSent.current) return;
    const node = slotRef.current;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const send = () => {
      if (impressionSent.current) return;
      impressionSent.current = true;
      void supabase?.functions.invoke("ads-api", { body: { action: "track_impression", campaign_id: ad.id } });
    };
    if (typeof IntersectionObserver === "undefined") {
      timer = setTimeout(send, 1200);
      return () => { if (timer) clearTimeout(timer); };
    }
    const observer = new IntersectionObserver(entries => {
      const visible = entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.6);
      if (visible && !impressionSent.current && !timer) timer = setTimeout(send, 1000);
      if (!visible && timer) { clearTimeout(timer); timer = null; }
    }, { threshold: [0, 0.6, 1] });
    observer.observe(node);
    return () => { observer.disconnect(); if (timer) clearTimeout(timer); };
  }, [ad?.id, userId]);

  async function openAd() {
    if (!ad) return;
    let destination = ad.destination_url;
    if (supabase) {
      // A click implies the creative was viewed; the database deduplicates this
      // against the visibility-based impression event.
      await supabase.functions.invoke("ads-api", {
        body: { action: "track_impression", campaign_id: ad.id },
      });
      const { data } = await supabase.functions.invoke("ads-api", {
        body: { action: "track_click", campaign_id: ad.id },
      });
      if (data?.destination_url) destination = data.destination_url;
    }
    try {
      const safe = new URL(destination, window.location.origin);
      if (!["http:", "https:"].includes(safe.protocol)) throw new Error("Unsupported ad destination");
      window.location.assign(safe.href);
    } catch {
      console.warn("Blocked invalid sponsored destination URL");
    }
  }

  return <>
    <GoogleAdSlot placement={placement}/>
    {loading || !ad ? null : <article ref={slotRef as React.RefObject<HTMLElement>} className="julm-sponsored-ad" data-placement={placement} aria-label={placement + " sponsored advertisement"}>
    <style>{`
      .julm-sponsored-ad{display:grid;grid-template-columns:minmax(0,1fr) minmax(150px,32%);gap:14px;align-items:center;margin:0 0 16px;padding:16px;border:1px solid rgba(99,102,241,.2);border-radius:18px;background:linear-gradient(145deg,var(--surface,#fff),color-mix(in srgb,var(--surface,#fff) 92%,#a5b4fc 8%));box-shadow:0 8px 22px rgba(15,23,42,.08);min-width:0}
      .julm-sponsored-copy{min-width:0}.julm-sponsored-label{display:inline-flex;align-items:center;gap:6px;color:#475569;font-size:10px;font-weight:900;letter-spacing:.08em;text-transform:uppercase}.julm-sponsored-ad h3{margin:8px 0 5px;font-size:17px;line-height:1.35;overflow-wrap:anywhere}.julm-sponsored-ad p{margin:0;color:var(--muted,#64748b);font-size:13px;line-height:1.55;overflow-wrap:anywhere}.julm-sponsored-ad button{display:inline-flex;align-items:center;gap:7px;margin-top:12px;border:1px solid #4f46e5;border-radius:10px;padding:9px 13px;background:linear-gradient(135deg,#4f46e5,#2563eb);color:white;font-weight:800;cursor:pointer}.julm-sponsored-ad img{width:100%;max-height:190px;aspect-ratio:16/10;object-fit:cover;border-radius:13px}.julm-sponsored-ad .julm-sponsored-placeholder{display:grid;place-items:center;min-height:110px;border-radius:13px;background:linear-gradient(145deg,#eef2ff,#dbeafe);color:#4338ca}
      .julm-sponsored-ad[data-placement="sidebar"]{grid-template-columns:1fr;padding:13px}.julm-sponsored-ad[data-placement="sidebar"] img{max-height:150px;order:-1}.julm-sponsored-ad[data-placement="stories"]{border-color:rgba(14,165,233,.35)}
      @media(max-width:560px){.julm-sponsored-ad{grid-template-columns:1fr;padding:13px}.julm-sponsored-ad img{max-height:180px;order:-1}.julm-sponsored-ad h3{font-size:16px}}
    `}</style>
    <div className="julm-sponsored-copy">
      <span className="julm-sponsored-label"><ShieldCheck size={13}/> Sponsored · Justice ULM</span>
      <h3>{ad.title}</h3>
      <p>{ad.description}</p>
      <button type="button" onClick={() => void openAd()}>বিস্তারিত দেখুন <ExternalLink size={14}/></button>
    </div>
    {ad.creative_url && !failedImage
      ? <img src={ad.creative_url} alt={ad.title} loading="lazy" onError={() => setFailedImage(true)}/>
      : <div className="julm-sponsored-placeholder"><Megaphone size={34}/></div>}
  </article>}
  </>;
}
