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
const mask = (value: string) => value.length < 5 ? "••••" : "••••" + value.slice(-4);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ success: false, error: "অনুমোদিত পদ্ধতি নয়।" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = req.headers.get("Authorization") || "";
  if (!url || !anon || !service) return reply({ success: false, error: "সার্ভার কনফিগারেশন সম্পূর্ণ নয়।" }, 503);
  if (!authorization.startsWith("Bearer ")) return reply({ success: false, error: "লগইন সেশন প্রয়োজন।" }, 401);

  const caller = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false } });
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: authData, error: authError } = await caller.auth.getUser();
  if (authError || !authData.user) return reply({ success: false, error: "লগইন সেশন যাচাই করা যায়নি।" }, 401);
  const userId = authData.user.id;

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ success: false, error: "অনুরোধের তথ্য সঠিক নয়।" }, 400); }
  const action = String(body.action || "");
  const db = admin.schema("private");

  try {
    if (action === "wallet_summary") {
      const [ledger, methods, requests, application] = await Promise.all([
        db.from("creator_wallet_ledger").select("id,amount,entry_type,description,created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(100),
        db.from("creator_payment_methods").select("id,method_type,account_holder,account_number,bank_name,branch_name,routing_number,is_default").eq("user_id", userId).order("created_at", { ascending: false }),
        db.from("creator_withdrawal_requests").select("id,amount,status,payout_reference,admin_note,requested_at,paid_at").eq("user_id", userId).order("requested_at", { ascending: false }).limit(50),
        admin.from("creator_monetization_applications").select("status").eq("user_id", userId).maybeSingle(),
      ]);
      for (const x of [ledger, methods, requests, application]) if (x.error) throw x.error;
      const entries = ledger.data || [];
      const balance = entries.reduce((sum: number, row: any) => sum + Number(row.amount), 0);
      const reserved = (requests.data || []).filter((r: any) => ["pending_review", "approved"].includes(r.status)).reduce((sum: number, r: any) => sum + Number(r.amount), 0);
      return reply({
        success: true,
        balance: Number(balance.toFixed(2)),
        reserved: Number(reserved.toFixed(2)),
        available: Number((balance - reserved).toFixed(2)),
        application_status: application.data?.status || "not_applied",
        entries,
        payment_methods: (methods.data || []).map((m: any) => ({ ...m, account_number_masked: mask(m.account_number), account_number: undefined })),
        withdrawals: requests.data || [],
        minimum_withdrawal: 500,
        currency: "BDT",
      });
    }

    if (action === "save_payment_method") {
      const methodType = String(body.method_type || "");
      const holder = String(body.account_holder || "").trim().slice(0, 120);
      const account = String(body.account_number || "").replace(/\s+/g, "").slice(0, 80);
      const bankName = String(body.bank_name || "").trim().slice(0, 120);
      const branchName = String(body.branch_name || "").trim().slice(0, 120);
      const routing = String(body.routing_number || "").trim().slice(0, 40);
      if (!["bank", "bkash", "nagad", "rocket"].includes(methodType) || holder.length < 2 || account.length < 6) {
        return reply({ success: false, error: "পেমেন্ট পদ্ধতি, অ্যাকাউন্টধারীর নাম ও সঠিক অ্যাকাউন্ট/মোবাইল নম্বর দিন।" }, 400);
      }
      if (methodType === "bank" && (!bankName || !branchName)) return reply({ success: false, error: "ব্যাংকের নাম ও শাখা লিখুন।" }, 400);
      const { data: kyc, error: kycError } = await admin.from("kyc_submissions").select("status").eq("user_id", userId).eq("status", "approved").maybeSingle();
      if (kycError) throw kycError;
      if (!kyc) return reply({ success: false, error: "পেমেন্ট পদ্ধতি সংরক্ষণের আগে KYC যাচাই অনুমোদিত হতে হবে।" }, 403);
      await db.from("creator_payment_methods").update({ is_default: false }).eq("user_id", userId);
      const { data, error } = await db.from("creator_payment_methods").insert({
        user_id: userId, method_type: methodType, account_holder: holder, account_number: account,
        bank_name: bankName || null, branch_name: branchName || null, routing_number: routing || null, is_default: true,
      }).select("id,method_type,account_holder,account_number,bank_name,branch_name,routing_number,is_default").single();
      if (error) throw error;
      return reply({ success: true, payment_method: { ...data, account_number_masked: mask(data.account_number), account_number: undefined } });
    }

    if (action === "request_withdrawal") {
      const amount = Number(body.amount);
      const methodId = String(body.payment_method_id || "");
      if (!Number.isFinite(amount) || amount < 500 || !/^[0-9a-f-]{36}$/i.test(methodId)) {
        return reply({ success: false, error: "ন্যূনতম ৫০০ টাকা এবং একটি সংরক্ষিত পেমেন্ট পদ্ধতি নির্বাচন করুন।" }, 400);
      }
      const { data: app, error: appError } = await admin.from("creator_monetization_applications").select("status").eq("user_id", userId).maybeSingle();
      if (appError) throw appError;
      if (app?.status !== "approved") return reply({ success: false, error: "মনিটাইজেশন অনুমোদিত না হলে টাকা উত্তোলন করা যাবে না।" }, 403);
      const { data: kyc, error: kycError } = await admin.from("kyc_submissions").select("status").eq("user_id", userId).eq("status", "approved").maybeSingle();
      if (kycError) throw kycError;
      if (!kyc) return reply({ success: false, error: "টাকা উত্তোলনের আগে KYC অনুমোদন প্রয়োজন।" }, 403);
      const { data, error } = await admin.rpc("service_request_creator_withdrawal", {
        p_user_id: userId, p_payment_method_id: methodId, p_amount: Number(amount.toFixed(2)),
      });
      if (error) throw error;
      return reply({ success: true, withdrawal: data });
    }

    if (action.startsWith("admin_")) {
      const { data: allowed, error: roleError } = await caller.rpc("is_ad_center_admin");
      if (roleError || allowed !== true) return reply({ success: false, error: "এই কাজের জন্য Admin অনুমতি প্রয়োজন।" }, 403);

      if (action === "admin_finance_list") {
        const [batches, withdrawals, totals] = await Promise.all([
          db.from("creator_ad_revenue_batches").select("*").order("created_at", { ascending: false }).limit(100),
          db.from("creator_withdrawal_requests").select("id,user_id,payment_method_id,amount,status,payout_reference,admin_note,requested_at,paid_at").order("requested_at", { ascending: false }).limit(200),
          db.from("creator_wallet_ledger").select("amount,entry_type"),
        ]);
        for (const x of [batches, withdrawals, totals]) if (x.error) throw x.error;
        const methodIds = [...new Set((withdrawals.data || []).map((w: any) => w.payment_method_id))];
        const userIds = [...new Set((withdrawals.data || []).map((w: any) => w.user_id))];
        const [methods, profiles] = await Promise.all([
          methodIds.length ? db.from("creator_payment_methods").select("id,method_type,account_holder,account_number,bank_name,branch_name,routing_number").in("id", methodIds) : Promise.resolve({ data: [], error: null }),
          userIds.length ? admin.from("profiles").select("id,display_name,username").in("id", userIds) : Promise.resolve({ data: [], error: null }),
        ]);
        if (methods.error) throw methods.error;
        if (profiles.error) throw profiles.error;
        const methodMap = new Map((methods.data || []).map((m: any) => [m.id, m]));
        const profileMap = new Map((profiles.data || []).map((p: any) => [p.id, p]));
        const rows = (withdrawals.data || []).map((w: any) => ({ ...w, payment_method: methodMap.get(w.payment_method_id) || null, creator: profileMap.get(w.user_id) || null }));
        const ledger = totals.data || [];
        return reply({
          success: true, batches: batches.data || [], withdrawals: rows,
          total_creator_earnings: Number(ledger.filter((x: any) => Number(x.amount) > 0).reduce((s: number, x: any) => s + Number(x.amount), 0).toFixed(2)),
          total_paid: Number(ledger.filter((x: any) => x.entry_type === "withdrawal_paid").reduce((s: number, x: any) => s + Math.abs(Number(x.amount)), 0).toFixed(2)),
        });
      }

      if (action === "admin_distribute_revenue") {
        const gross = Number(body.gross_amount), share = Number(body.creator_share_pct);
        const start = String(body.period_start || ""), end = String(body.period_end || ""), reference = String(body.reference || "").trim();
        if (!Number.isFinite(gross) || gross <= 0 || !Number.isFinite(share) || share < 0 || share > 100 || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end) || reference.length < 4) {
          return reply({ success: false, error: "আয়ের পরিমাণ, সময়সীমা, ০-১০০% ক্রিয়েটর অংশ এবং ইউনিক রেফারেন্স দিন।" }, 400);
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
          return reply({ success: false, error: "উত্তোলন আবেদন বা সিদ্ধান্ত সঠিক নয়।" }, 400);
        }
        const { data, error } = await admin.rpc("service_review_creator_withdrawal", {
          p_actor: userId, p_request_id: requestId, p_decision: decision,
          p_payout_reference: String(body.payout_reference || ""), p_note: String(body.note || ""),
        });
        if (error) throw error;
        return reply({ success: true, result: data });
      }
    }

    return reply({ success: false, error: "এই কাজটি চেনা যায়নি।" }, 400);
  } catch (error) {
    console.error("creator-wallet error", error);
    return reply({ success: false, error: error instanceof Error ? error.message : "আর্থিক কাজ সম্পন্ন করা যায়নি।" }, 500);
  }
});