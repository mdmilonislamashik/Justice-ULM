import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function hash(value: string, pepper: string) {
  const bytes = new TextEncoder().encode(pepper + ":" + value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "অনুমোদিত পদ্ধতি নয়।" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return json({ error: "সার্ভার কনফিগারেশন সম্পূর্ণ নয়।" }, 503);
  }

  const ip = req.headers.get("cf-connecting-ip")?.trim()
    || req.headers.get("x-real-ip")?.trim()
    || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (!ip) return json({ error: "আপনার নেটওয়ার্ক ঠিকানা যাচাই করা যায়নি। পরে আবার চেষ্টা করুন।" }, 503);

  let payload: { email?: string; password?: string; deviceId?: string };
  try {
    payload = await req.json();
  } catch {
    return json({ error: "অনুরোধের তথ্য সঠিক নয়।" }, 400);
  }

  const email = payload.email?.trim().toLowerCase();
  const password = payload.password ?? "";
  const deviceId = payload.deviceId ?? "";
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
    return json({ error: "সঠিক ইমেইল এবং কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন।" }, 400);
  }
  if (!/^[0-9a-f-]{36}$/i.test(deviceId)) {
    return json({ error: "ডিভাইস যাচাই করা যায়নি। পেজ রিফ্রেশ করে আবার চেষ্টা করুন।" }, 400);
  }

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const publicClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const ipHash = await hash(ip, serviceKey);
  const deviceHash = await hash(deviceId, serviceKey);

  const { data: claim, error: claimError } = await admin
    .schema("private")
    .from("registration_claims")
    .insert({ ip_hash: ipHash, device_hash: deviceHash })
    .select("id")
    .single();

  if (claimError) {
    if (claimError.code === "23505") {
      return json({ success: false, error: "এই ফোন বা IP ঠিকানা থেকে ইতিমধ্যে একটি অ্যাকাউন্ট তৈরি হয়েছে। দ্বিতীয় অ্যাকাউন্ট খোলা যাবে না।" });
    }
    return json({ error: "অ্যাকাউন্ট তৈরির নিরাপত্তা যাচাই সম্পন্ন হয়নি। পরে আবার চেষ্টা করুন।" }, 500);
  }

  const { data, error } = await publicClient.auth.signUp({ email, password });
  if (error || !data.user) {
    await admin.schema("private").from("registration_claims").delete().eq("id", claim.id);
    return json({ error: error?.message ?? "অ্যাকাউন্ট তৈরি করা যায়নি।" }, 400);
  }

  const { error: linkError } = await admin
    .schema("private")
    .from("registration_claims")
    .update({ user_id: data.user.id })
    .eq("id", claim.id);

  if (linkError) {
    await admin.auth.admin.deleteUser(data.user.id);
    await admin.schema("private").from("registration_claims").delete().eq("id", claim.id);
    return json({ error: "অ্যাকাউন্ট নিরাপদভাবে সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।" }, 500);
  }

  return json({
    success: true,
    message: data.session
      ? "অ্যাকাউন্ট তৈরি হয়েছে।"
      : "অ্যাকাউন্ট তৈরির অনুরোধ সফল। ইমেইল যাচাই করতে হবে।",
    needsEmailConfirmation: !data.session,
  });
});
