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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ success: false, error: "Method not allowed." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = req.headers.get("Authorization") || "";
  if (!url || !anon || !service) return reply({ success: false, error: "Server configuration is incomplete." }, 503);
  if (!authorization.startsWith("Bearer ")) return reply({ success: false, error: "An active login session is required." }, 401);

  const caller = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: authData, error: authError } = await caller.auth.getUser();
  if (authError || !authData.user) return reply({ success: false, error: "The login session could not be verified." }, 401);
  const userId = authData.user.id;

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ success: false, error: "Invalid request payload." }, 400); }
  const action = String(body.action || "");

  try {
    if (action === "wallet_summary") {
      const { data, error } = await admin.rpc("service_get_creator_wallet", { p_user_id: userId });
      if (error) throw error;
      return reply(data || { success: true });
    }

    if (action === "save_payment_method") {
      const methodType = String(body.method_type || "");
      const holder = String(body.account_holder || "").trim().slice(0, 120);
      const account = String(body.account_number || "").replace(/\s+/g, "").slice(0, 80);
      const bankName = String(body.bank_name || "").trim().slice(0, 120);
      const branchName = String(body.branch_name || "").trim().slice(0, 120);
      const routing = String(body.routing_number || "").trim().slice(0, 40);
      if (!["bank", "bkash", "nagad", "rocket"].includes(methodType) || holder.length < 2 || account.length < 6) {
        return reply({ success: false, error: "Provide a payment method, account holder name, and a valid account or mobile number." }, 400);
      }
      if (methodType === "bank" && (!bankName || !branchName)) return reply({ success: false, error: "Enter the bank name and branch." }, 400);
      const { data: kyc, error: kycError } = await admin.from("kyc_submissions")
        .select("id").eq("user_id", userId).eq("status", "approved").maybeSingle();
      if (kycError) throw kycError;
      if (!kyc) return reply({ success: false, error: "KYC approval is required before adding a payment method." }, 403);
      const { data, error } = await admin.rpc("service_save_creator_payment_method", {
        p_user_id: userId, p_method_type: methodType, p_account_holder: holder,
        p_account_number: account, p_bank_name: bankName || null,
        p_branch_name: branchName || null, p_routing_number: routing || null,
      });
      if (error) throw error;
      return reply({ success: true, payment_method: data });
    }

    if (action === "request_withdrawal") {
      const amount = Number(body.amount);
      const methodId = String(body.payment_method_id || "");
      if (!Number.isFinite(amount) || amount < 500 || !/^[0-9a-f-]{36}$/i.test(methodId)) {
        return reply({ success: false, error: "The minimum withdrawal is BDT 500. Select a saved payment method." }, 400);
      }
      const { data: app, error: appError } = await admin.from("creator_monetization_applications").select("status").eq("user_id", userId).maybeSingle();
      if (appError) throw appError;
      if (app?.status !== "approved") return reply({ success: false, error: "Withdrawals are unavailable until monetization is approved." }, 403);
      const { data: kyc, error: kycError } = await admin.from("kyc_submissions").select("status").eq("user_id", userId).eq("status", "approved").maybeSingle();
      if (kycError) throw kycError;
      if (!kyc) return reply({ success: false, error: "KYC approval is required before requesting a withdrawal." }, 403);
      const { data, error } = await admin.rpc("service_request_creator_withdrawal", {
        p_user_id: userId, p_payment_method_id: methodId, p_amount: Number(amount.toFixed(2)),
      });
      if (error) throw error;
      return reply({ success: true, withdrawal: data });
    }

    if (action.startsWith("admin_")) {
      const { data: allowed, error: roleError } = await caller.rpc("is_ad_center_admin");
      if (roleError || allowed !== true) return reply({ success: false, error: "Admin permission is required for this action." }, 403);

      if (action === "admin_finance_list") {
        const { data, error } = await admin.rpc("service_get_admin_creator_finance");
        if (error) throw error;
        return reply({ success: true, ...(data || {}) });
      }

      if (action === "admin_review_monetization") {
        const applicationId = String(body.application_id || "");
        const decision = String(body.decision || "");
        if (!/^[0-9a-f-]{36}$/i.test(applicationId) || !["approved", "rejected"].includes(decision)) {
          return reply({ success: false, error: "Invalid creator application or decision." }, 400);
        }
        const { data, error } = await admin.rpc("service_review_creator_monetization_application", {
          p_actor: userId, p_application_id: applicationId, p_decision: decision, p_note: String(body.note || ""),
        });
        if (error) throw error;
        return reply({ success: true, result: data });
      }

      if (action === "admin_distribute_revenue") {
        const gross = Number(body.gross_amount), share = Number(body.creator_share_pct);
        const start = String(body.period_start || ""), end = String(body.period_end || ""), reference = String(body.reference || "").trim();
        if (!Number.isFinite(gross) || gross <= 0 || !Number.isFinite(share) || share < 0 || share > 100 || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || reference.length < 4) {
          return reply({ success: false, error: "Provide the revenue amount, date range, a creator share between 0 and 100%, and a unique reference." }, 400);
        }
        const { data, error } = await admin.rpc("service_distribute_creator_ad_revenue", {
          p_actor: userId, p_period_start: start, p_period_end: end, p_gross_amount: gross,
          p_creator_share_pct: share, p_reference: reference, p_note: String(body.note || ""),
        });
        if (error) throw error;
        return reply({ success: true, distribution: data });
      }

      if (action === "admin_review_withdrawal") {
        const requestId = String(body.request_id || "");
        const decision = String(body.decision || "");
        if (!/^[0-9a-f-]{36}$/i.test(requestId) || !["approved", "rejected", "paid"].includes(decision)) {
          return reply({ success: false, error: "Invalid withdrawal request or decision." }, 400);
        }
        const { data, error } = await admin.rpc("service_review_creator_withdrawal", {
          p_actor: userId, p_request_id: requestId, p_decision: decision,
          p_payout_reference: String(body.payout_reference || ""), p_note: String(body.note || ""),
        });
        if (error) throw error;
        return reply({ success: true, result: data });
      }
    }

    return reply({ success: false, error: "Unknown action." }, 400);
  } catch (error) {
    console.error("creator-wallet error", error);
    return reply({ success: false, error: error instanceof Error ? error.message : "The financial action could not be completed." }, 500);
  }
});