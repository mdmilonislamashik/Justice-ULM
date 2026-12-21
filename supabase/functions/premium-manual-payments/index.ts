import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const reply = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });
const validUuid = (v: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply({ success: false, error: "Method not allowed." }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const auth = req.headers.get("Authorization") || "";
  if (!url || !anon || !service) return reply({ success: false, error: "Server configuration is incomplete." }, 503);
  if (!auth.startsWith("Bearer ")) return reply({ success: false, error: "Login required." }, 401);

  const caller = createClient(url, anon, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: authData, error: authError } = await caller.auth.getUser();
  if (authError || !authData.user) return reply({ success: false, error: "Login session is invalid." }, 401);
  const actorId = authData.user.id;

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ success: false, error: "Invalid request." }, 400); }
  const action = String(body.action || "");

  try {
    if (action === "methods") {
      const { data, error } = await admin.from("premium_manual_payment_methods")
        .select("id,provider,label,account_name,account_number,instructions")
        .eq("is_active", true).order("created_at", { ascending: true });
      if (error) throw error;
      return reply({ success: true, methods: data || [] });
    }

    if (action === "submit") {
      const planCode = String(body.planCode || "");
      const methodId = String(body.methodId || "");
      const senderAccount = String(body.senderAccount || "").trim().slice(0, 80);
      const transactionReference = String(body.transactionReference || "").trim().slice(0, 120);
      const receiptUrl = String(body.receiptUrl || "").trim().slice(0, 1000);
      if (!validUuid(methodId) || senderAccount.length < 5 || transactionReference.length < 5)
        return reply({ success: false, error: "প্রেরকের নম্বর এবং সঠিক Transaction ID দিন।" }, 400);
      if (receiptUrl && !/^https:\/\//i.test(receiptUrl))
        return reply({ success: false, error: "Receipt link অবশ্যই HTTPS হতে হবে।" }, 400);

      const { data: plan, error: planError } = await admin.from("premium_plan_catalog")
        .select("code,price_bdt,duration_days,is_visible").eq("code", planCode).eq("is_visible", true).maybeSingle();
      if (planError) throw planError;
      if (!plan) return reply({ success: false, error: "এই Premium package পাওয়া যায়নি।" }, 404);

      const { data: method, error: methodError } = await admin.from("premium_manual_payment_methods")
        .select("id").eq("id", methodId).eq("is_active", true).maybeSingle();
      if (methodError) throw methodError;
      if (!method) return reply({ success: false, error: "এই payment method বর্তমানে চালু নেই।" }, 404);

      const { data, error } = await admin.from("premium_manual_payment_submissions").insert({
        user_id: actorId, plan_code: plan.code, payment_method_id: methodId,
        amount_bdt: plan.price_bdt, sender_account: senderAccount,
        transaction_reference: transactionReference, receipt_url: receiptUrl || null,
      }).select("id,status,amount_bdt,created_at").single();
      if (error?.code === "23505") return reply({ success: false, error: "এই Transaction ID আগেই জমা দেওয়া হয়েছে।" }, 409);
      if (error) throw error;
      return reply({ success: true, submission: data, message: "পেমেন্ট তথ্য জমা হয়েছে। অ্যাডমিন টাকা যাচাই করে অনুমোদন দিলে Premium চালু হবে।" });
    }

    if (action === "my_submissions") {
      const { data, error } = await admin.from("premium_manual_payment_submissions")
        .select("id,plan_code,amount_bdt,sender_account,transaction_reference,receipt_url,status,admin_note,created_at,reviewed_at")
        .eq("user_id", actorId).order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return reply({ success: true, submissions: data || [] });
    }

    const { data: allowed, error: roleError } = await caller.rpc("is_ad_center_admin");
    if (roleError || allowed !== true) return reply({ success: false, error: "Admin permission required." }, 403);

    if (action === "admin_methods") {
      const { data, error } = await admin.from("premium_manual_payment_methods").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return reply({ success: true, methods: data || [] });
    }

    if (action === "admin_save_method") {
      const id = String(body.id || "");
      const provider = String(body.provider || "other");
      const label = String(body.label || "").trim().slice(0, 80);
      const accountNumber = String(body.accountNumber || "").trim().slice(0, 80);
      const accountName = String(body.accountName || "").trim().slice(0, 100);
      const instructions = String(body.instructions || "").trim().slice(0, 1000);
      if (!["bkash", "nagad", "rocket", "bank", "upay", "other"].includes(provider) || !label || !accountNumber)
        return reply({ success: false, error: "Provider, display name এবং receiving account number আবশ্যক।" }, 400);
      const payload = { provider, label, account_number: accountNumber, account_name: accountName || null, instructions: instructions || null, is_active: true, updated_at: new Date().toISOString() };
      const result = id && validUuid(id)
        ? await admin.from("premium_manual_payment_methods").update(payload).eq("id", id).select("id").single()
        : await admin.from("premium_manual_payment_methods").insert({ ...payload, created_by: actorId }).select("id").single();
      if (result.error) throw result.error;
      return reply({ success: true, message: "Manual payment method saved." });
    }

    if (action === "admin_toggle_method") {
      const id = String(body.id || "");
      if (!validUuid(id)) return reply({ success: false, error: "Invalid method ID." }, 400);
      const { data: row, error: readError } = await admin.from("premium_manual_payment_methods").select("is_active").eq("id", id).maybeSingle();
      if (readError) throw readError;
      if (!row) return reply({ success: false, error: "Payment method not found." }, 404);
      const { error } = await admin.from("premium_manual_payment_methods").update({ is_active: !row.is_active, updated_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
      return reply({ success: true });
    }

    if (action === "admin_submissions") {
      const { data, error } = await admin.from("premium_manual_payment_submissions")
        .select("id,user_id,plan_code,amount_bdt,sender_account,transaction_reference,receipt_url,status,admin_note,created_at,reviewed_at,premium_manual_payment_methods(provider,label,account_number)")
        .order("created_at", { ascending: false }).limit(500);
      if (error) throw error;
      const ids = [...new Set((data || []).map((x: any) => x.user_id))];
      const { data: profiles, error: profileError } = ids.length
        ? await admin.from("profiles").select("id,display_name,username").in("id", ids)
        : { data: [], error: null };
      if (profileError) throw profileError;
      const map = new Map((profiles || []).map((profile: any) => [profile.id, profile]));
      return reply({ success: true, submissions: (data || []).map((x: any) => ({ ...x, profile: map.get(x.user_id) || null })) });
    }

    if (action === "admin_review") {
      const id = String(body.id || "");
      const decision = String(body.decision || "");
      const note = String(body.note || "").trim().slice(0, 1000);
      if (!validUuid(id) || !["approve", "reject"].includes(decision))
        return reply({ success: false, error: "Invalid review request." }, 400);

      const { data, error } = await admin.rpc("admin_review_premium_payment", {
        p_actor: actorId,
        p_submission_id: id,
        p_decision: decision,
        p_note: note || null,
      });
      if (error) {
        if (error.code === "42501") return reply({ success: false, error: "Admin permission required." }, 403);
        if (error.code === "P0002") return reply({ success: false, error: "Payment submission or user account not found." }, 404);
        throw error;
      }
      if (!data?.success && data?.already_reviewed)
        return reply({ success: false, error: "এই পেমেন্ট আগে থেকেই review করা হয়েছে।", status: data.status }, 409);
      if (!data?.success) return reply({ success: false, error: "Payment review was not completed." }, 409);
      return reply({
        success: true,
        message: decision === "approve" ? "Payment approved and Premium membership granted." : "Payment rejected.",
        membership: data.membership || null,
      });
    }

    return reply({ success: false, error: "Unknown action." }, 400);
  } catch (error) {
    console.error("premium-manual-payments", error);
    return reply({ success: false, error: error instanceof Error ? error.message : "Unexpected server error." }, 500);
  }
});