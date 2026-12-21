import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function reply(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

function scan(source: string): string[] {
  const reasons: string[] = [];
  const code = source.slice(0, 100_000);

  if (
    /(document\.cookie|localStorage|sessionStorage)/i.test(code) &&
    /(fetch|XMLHttpRequest|sendBeacon|WebSocket)\s*\(/i.test(code) &&
    /(password|passwd|credential|auth[_-]?token|keylog|keystroke)/i.test(code) &&
    /(steal|exfiltrat|harvest|capture|keylog|keystroke)/i.test(code)
  ) reasons.push("লগইন তথ্য বা ব্যক্তিগত ডেটা চুরি/বাইরে পাঠানোর প্যাটার্ন");

  if (
    /addEventListener\s*\(\s*["'](?:keydown|keypress|keyup)["']/i.test(code) &&
    /(fetch|XMLHttpRequest|sendBeacon|WebSocket)\s*\(/i.test(code) &&
    /(keylog|keystroke|captureKeys|logKeys)/i.test(code)
  ) reasons.push("গোপনে কী-স্ট্রোক সংগ্রহ ও পাঠানোর প্যাটার্ন");

  if (
    /(?:curl|wget)[^\n]*\|\s*(?:sh|bash|zsh)/i.test(code) ||
    /powershell[^\n]*(?:-enc|-encodedcommand)/i.test(code) ||
    (/(?:eval|new\s+Function|child_process|execSync|spawnSync)/i.test(code) &&
      /(?:https?:\/\/|atob\s*\(|base64\s+--decode)/i.test(code))
  ) reasons.push("রিমোট কোড এক্সিকিউশন বা ক্ষতিকর payload loader");

  if (
    (/(?:rm\s+-rf\s+\/|format\s+[a-z]:|del\s+\/s\s+\/q)/i.test(code) &&
      /(?:ransom|wipe|destroy|victim|decrypt|payment)/i.test(code)) ||
    (/(?:fs\.(?:rm|rmSync|unlink|unlinkSync)|shutil\.rmtree)\s*\(/i.test(code) &&
      /(?:ransom|wipe|destroy|victim|encrypt)/i.test(code))
  ) reasons.push("ফাইল ধ্বংস বা ransomware-ধরনের আচরণ");

  if (
    (/while\s*\(\s*true\s*\)/i.test(code) &&
      /(?:fetch|XMLHttpRequest|sendBeacon)\s*\(/i.test(code) &&
      /(?:ddos|flood|botnet|request loop)/i.test(code)) ||
    /(?:ddos|http[-_ ]?flood|syn[-_ ]?flood|botnet)/i.test(code)
  ) reasons.push("DDoS, flood বা ক্ষতিকর automation");

  return reasons;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ allowed: false, message: "POST required" }, 405);

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    const token = authorization.replace(/^Bearer\s+/i, "");
    if (!token || token === authorization) return reply({ allowed: false, message: "লগইন যাচাই করা যায়নি।" }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    if (!url || !key) return reply({ allowed: false, message: "নিরাপত্তা যাচাই সাময়িকভাবে অনুপলব্ধ।" }, 503);

    const client = createClient(url, key, { global: { headers: { Authorization: authorization } } });
    const { data: userData, error: authError } = await client.auth.getUser(token);
    if (authError || !userData.user) return reply({ allowed: false, message: "লগইন যাচাই ব্যর্থ হয়েছে।" }, 401);

    const body = await req.json().catch(() => null);
    const source = typeof body?.code === "string" ? body.code : "";
    if (!source.trim()) return reply({ allowed: false, message: "কোড খালি রাখা যাবে না।" }, 400);
    if (source.length > 100_000) return reply({ allowed: false, message: "কোডের সীমা ১,০০,০০০ অক্ষর।" }, 413);

    const reasons = scan(source);
    if (reasons.length) return reply({
      allowed: false,
      message: "নিরাপত্তা নীতির কারণে এই কোড পোস্ট করা যাচ্ছে না।",
      reasons,
    });
    return reply({ allowed: true, message: "নিরাপত্তা যাচাই সম্পন্ন।" });
  } catch {
    return reply({ allowed: false, message: "নিরাপত্তা যাচাই ব্যর্থ হয়েছে। পরে আবার চেষ্টা করুন।" }, 500);
  }
});
