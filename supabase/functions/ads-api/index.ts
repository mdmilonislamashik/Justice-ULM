import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const uuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ success: false, error: "অনুমোদিত পদ্ধতি নয়।" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = req.headers.get("Authorization") || "";
  if (!url || !anon || !service) return reply({ success: false, error: "সার্ভার কনফিগারেশন সম্পূর্ণ নয়।" }, 503);
  if (!authorization.startsWith("Bearer ")) return reply({ success: false, error: "লগইন সেশন প্রয়োজন।" }, 401);

  const caller = createClient(url, anon, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await caller.auth.getUser();
  if (authError || !authData.user) return reply({ success: false, error: "লগইন সেশন যাচাই করা যায়নি।" }, 401);
  const userId = authData.user.id;

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ success: false, error: "অনুরোধের তথ্য সঠিক নয়।" }, 400); }
  const action = String(body.action || "");

  try {
    if (action === "serve") {
      const placement = String(body.placement || "feed");
      if (!["feed", "stories", "sidebar", "reels", "video"].includes(placement)) return reply({ success: false, error: "বিজ্ঞাপনের স্থান সঠিক নয়।" }, 400);\n      const creatorId = String(body.creator_id || "");\n      if (["reels", "video"].includes(placement) && !uuid(creatorId)) return reply({ success: false, error: "এই বিজ্ঞাপনের জন্য Creator ID প্রয়োজন।" }, 400);
      const { data: membership, error: membershipError } = await caller.rpc("get_my_premium_membership");
      if (membershipError) throw membershipError;
      if (membership?.is_premium === true) return reply({ success: true, ads: [], premium_ad_free: true });
      const { data, error } = await admin.rpc("service_get_live_ads", { p_viewer_id: userId, p_placement: placement, p_creator_id: uuid(creatorId) ? creatorId : null });
      if (error) throw error;
      return reply(data || { success: true, ads: [] });
    }

    if (action === "track_impression" || action === "track_click") {
      const campaignId = String(body.campaign_id || "");
      if (!uuid(campaignId)) return reply({ success: false, error: "বিজ্ঞাপন আইডি সঠিক নয়।" }, 400);
      const eventType = action === "track_click" ? "click" : "impression";
      const { data, error } = await admin.rpc("service_record_ad_event", {
        p_campaign_id: campaignId, p_viewer_id: userId, p_event_type: eventType,
      });
      if (error) throw error;
      return reply(data || { success: false, counted: false });
    }

    if (action === "payment_instructions") {
      const { data, error } = await admin.rpc("service_get_ad_payment_instructions");
      if (error) throw error;
      return reply(data || { success: true, instructions: "" });
    }

    if (action === "submit_payment") {
      const campaignId = String(body.campaign_id || "");
      const amount = Number(body.amount);
      const method = String(body.method || "");
      const reference = String(body.reference || "").trim().slice(0, 120);
      const proofUrl = String(body.proof_url || "").trim();
      if (!uuid(campaignId) || !Number.isFinite(amount) || amount <= 0 ||
          !["bank", "bkash", "nagad", "rocket"].includes(method) || reference.length < 4) {
        return reply({ success: false, error: "ক্যাম্পেইন, পরিমাণ, পেমেন্ট পদ্ধতি ও Transaction ID সঠিকভাবে দিন।" }, 400);
      }
      if (proofUrl) {
        try { const parsed = new URL(proofUrl); if (parsed.protocol !== "https:") throw new Error("https required"); }
        catch { return reply({ success: false, error: "পেমেন্ট প্রমাণের লিংকটি HTTPS হতে হবে।" }, 400); }
      }
      const { data, error } = await admin.rpc("service_submit_ad_payment", {
        p_advertiser_id: userId, p_campaign_id: campaignId, p_amount: Number(amount.toFixed(2)),
        p_method: method, p_reference: reference, p_proof_url: proofUrl || null,
      });
      if (error) throw error;
      return reply(data || { success: false, error: "পেমেন্ট জমা দেওয়া যায়নি।" });
    }

    if (action === "admin_payment_queue" || action === "admin_review_payment" || action === "admin_review_campaign" || action === "admin_payment_settings" || action === "admin_save_payment_instructions") {
      const { data: allowed, error: roleError } = await caller.rpc("is_ad_center_admin");
      if (roleError || allowed !== true) return reply({ success: false, error: "এই কাজের জন্য Admin অনুমতি প্রয়োজন।" }, 403);
      if (action === "admin_payment_queue") {
        const { data, error } = await admin.rpc("service_get_ad_payment_queue", { p_actor: userId });
        if (error) throw error;
        return reply(data || { success: true, payments: [] });
      }
      if (action === "admin_payment_settings") {
        const { data, error } = await admin.rpc("service_get_ad_payment_instructions");
        if (error) throw error;
        return reply(data || { success: true, instructions: "" });
      }
      if (action === "admin_save_payment_instructions") {
        const instructions = String(body.instructions || "").trim();
        if (instructions.length > 1500) return reply({ success: false, error: "পেমেন্ট নির্দেশনা সর্বোচ্চ ১৫০০ অক্ষরের মধ্যে লিখুন।" }, 400);
        const { data, error } = await admin.rpc("service_save_ad_payment_instructions", {
          p_actor: userId, p_instructions: instructions,
        });
        if (error) throw error;
        return reply(data || { success: false, error: "পেমেন্ট নির্দেশনা সংরক্ষণ করা যায়নি।" });
      }
      if (action === "admin_review_campaign") {
        const campaignId = String(body.campaign_id || "");
        const decision = String(body.decision || "");
        if (!uuid(campaignId) || !["approved", "rejected", "active", "paused"].includes(decision)) {
          return reply({ success: false, error: "ক্যাম্পেইন বা সিদ্ধান্ত সঠিক নয়।" }, 400);
        }
        const { data, error } = await admin.rpc("service_review_ad_campaign", {
          p_actor: userId, p_campaign_id: campaignId, p_decision: decision,
          p_note: String(body.note || "").trim().slice(0, 500),
        });
        if (error) throw error;
        return reply(data || { success: false, error: "ক্যাম্পেইনের অবস্থা পরিবর্তন করা যায়নি।" });
      }
      const submissionId = String(body.submission_id || "");
      const decision = String(body.decision || "");
      if (!uuid(submissionId) || !["approved", "rejected"].includes(decision)) {
        return reply({ success: false, error: "পেমেন্ট আবেদন বা সিদ্ধান্ত সঠিক নয়।" }, 400);
      }
      const { data, error } = await admin.rpc("service_review_ad_payment", {
        p_actor: userId, p_submission_id: submissionId, p_decision: decision,
        p_note: String(body.note || "").trim().slice(0, 500),
      });
      if (error) throw error;
      return reply(data || { success: false, error: "পেমেন্ট যাচাই করা যায়নি।" });
    }

    return reply({ success: false, error: "এই কাজটি চেনা যায়নি।" }, 400);
  } catch (error) {
    console.error("ads-api error", error);
    return reply({ success: false, error: error instanceof Error ? error.message : "বিজ্ঞাপন সংক্রান্ত কাজ সম্পন্ন হয়নি।" }, 500);
  }
});
