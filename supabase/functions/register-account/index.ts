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
  if (req.method !== "POST") return reply({ success: false, error: "অনুমোদিত পদ্ধতি নয়।" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return reply({ success: false, error: "সার্ভার কনফিগারেশন সম্পূর্ণ নয়।" }, 503);

  const ip = req.headers.get("cf-connecting-ip")?.trim()
    || req.headers.get("x-real-ip")?.trim()
    || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (!ip) return reply({ success: false, error: "নেটওয়ার্ক ঠিকানা যাচাই করা যায়নি।" }, 503);

  let body: { email?: string; password?: string; deviceId?: string };
  try {
    body = await req.json();
  } catch {
    return reply({ success: false, error: "অনুরোধের তথ্য সঠিক নয়।" }, 400);
  }

  const email = body.email?.trim().toLowerCase();
  const password = body.password ?? "";
  const deviceId = body.deviceId ?? "";
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
    return reply({ success: false, error: "সঠিক ইমেইল এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।" }, 400);
  }
  if (!/^[0-9a-f-]{36}$/i.test(deviceId)) {
    return reply({ success: false, error: "ডিভাইস যাচাই করা যায়নি। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।" }, 400);
  }

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const auth = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const digest = async (value: string) => {
    const bytes = new TextEncoder().encode(service + ":" + value);
    const sum = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(sum), b => b.toString(16).padStart(2, "0")).join("");
  };

  const ipHash = await digest(ip);
  const deviceHash = await digest(deviceId);

  // Clear abandoned, unclaimed registration attempts after a short safety window.
  // Claims attached to real Auth users are never removed here.
  const staleBefore = new Date(Date.now() - 15 * 60 * 1000).toISOString();
  const { error: staleCleanupError } = await admin
    .from("registration_claims")
    .delete()
    .is("user_id", null)
    .lt("created_at", staleBefore)
    .or(`ip_hash.eq.${ipHash},device_hash.eq.${deviceHash}`);
  if (staleCleanupError) {
    console.error("stale registration claim cleanup failed", staleCleanupError.message);
    return reply({ success: false, error: "পুরোনো রেজিস্ট্রেশন যাচাই পরিষ্কার করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।" }, 503);
  }

  const { data: claim, error: claimError } = await admin
    .from("registration_claims")
    .insert({ ip_hash: ipHash, device_hash: deviceHash })
    .select("id")
    .single();

  if (claimError) {
    if (claimError.code === "23505") {
      return reply({ success: false, error: "এই ফোন বা IP ঠিকানা থেকে ইতিমধ্যে একটি অ্যাকাউন্ট তৈরি হয়েছে। দ্বিতীয় অ্যাকাউন্ট খোলা যাবে না।" });
    }
    return reply({ success: false, error: "অ্যাকাউন্ট তৈরির নিরাপত্তা যাচাই সম্পন্ন হয়নি।" }, 500);
  }

  const { data, error } = await auth.auth.signUp({
    email,
    password,
    options: { data: { registration_claim_id: claim.id } },
  });

  if (error || !data.user) {
    await admin.from("registration_claims").delete().eq("id", claim.id);
    return reply({ success: false, error: error?.message ?? "অ্যাকাউন্ট তৈরি করা যায়নি।" });
  }

  return reply({
    success: true,
    message: data.session ? "অ্যাকাউন্ট তৈরি হয়েছে।" : "অ্যাকাউন্ট তৈরির অনুরোধ সফল। ইমেইল যাচাই করতে হবে।",
  });
});
