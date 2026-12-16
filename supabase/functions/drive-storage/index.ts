import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-file-name, x-file-size, x-file-sha256, x-visibility",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (value: string) => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map(v => v.toString(16).padStart(2, "0")).join("");
};
async function encryptionKey() {
  const raw = Deno.env.get("STORAGE_TOKEN_ENCRYPTION_KEY") || "";
  if (!raw) throw new Error("STORAGE_TOKEN_ENCRYPTION_KEY secret is missing");
  const bytes = unb64(raw);
  if (bytes.length !== 32) throw new Error("STORAGE_TOKEN_ENCRYPTION_KEY must be base64-encoded 32 random bytes");
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function encrypt(value: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await encryptionKey();
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(value));
  return b64(new Uint8Array([...iv, ...new Uint8Array(encrypted)]));
}
async function decrypt(value: string) {
  const bytes = unb64(value);
  const key = await encryptionKey();
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12));
  return new TextDecoder().decode(plain);
}
const appUrl = () => (Deno.env.get("APP_BASE_URL") || "https://justice-ulm.vercel.app").replace(/\/$/, "");
const redirectUri = () => Deno.env.get("GOOGLE_DRIVE_REDIRECT_URI") ||
  Deno.env.get("SUPABASE_URL") + "/functions/v1/drive-storage";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anon || !service) return json({ success: false, error: "Server configuration is incomplete." }, 503);
  const admin = createClient(supabaseUrl, service, { auth: { persistSession: false, autoRefreshToken: false } });

  // Google redirects here without a Supabase session. A one-time, expiring state binds
  // the callback to the administrator who initiated the OAuth flow.
  const url = new URL(req.url);
  if (req.method === "GET" && url.searchParams.has("code")) {
    const code = url.searchParams.get("code") || "";
    const state = url.searchParams.get("state") || "";
    const stateHash = await sha256(state);
    const { data: stateRow, error: stateError } = await admin.from("storage_drive_oauth_states")
      .select("initiated_by,expires_at").eq("state_hash", stateHash).maybeSingle();
    if (stateError || !stateRow || new Date(stateRow.expires_at).getTime() < Date.now()) {
      return new Response("OAuth state invalid or expired. Return to Justice ULM and try again.", { status: 400 });
    }
    await admin.from("storage_drive_oauth_states").delete().eq("state_hash", stateHash);
    try {
      const clientId = Deno.env.get("GOOGLE_CLIENT_ID") || "";
      const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET") || "";
      if (!clientId || !clientSecret) throw new Error("Google OAuth credentials are not configured.");
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri(), grant_type: "authorization_code" }),
      });
      const tokens = await tokenResponse.json();
      if (!tokenResponse.ok || !tokens.access_token) throw new Error(tokens.error_description || tokens.error || "Google token exchange failed.");
      if (!tokens.refresh_token) throw new Error("Google did not return a refresh token. Remove the app from Google Account permissions and reconnect with consent.");
      const profileResponse = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", { headers: { Authorization: "Bearer " + tokens.access_token } });
      const profile = await profileResponse.json();
      if (!profileResponse.ok || !profile.sub || !profile.email) throw new Error("Could not verify the Google account.");
      const aboutResponse = await fetch("https://www.googleapis.com/drive/v3/about?fields=user,storageQuota", { headers: { Authorization: "Bearer " + tokens.access_token } });
      const about = aboutResponse.ok ? await aboutResponse.json() : {};
      const { error: saveError } = await admin.from("storage_drive_accounts").upsert({
        provider: "google_drive", google_subject: profile.sub, drive_email: profile.email,
        display_name: profile.name || profile.email,
        encrypted_access_token: await encrypt(tokens.access_token),
        encrypted_refresh_token: await encrypt(tokens.refresh_token),
        token_expires_at: new Date(Date.now() + Number(tokens.expires_in || 3600) * 1000).toISOString(),
        storage_limit_bytes: about.storageQuota?.limit ? Number(about.storageQuota.limit) : null,
        storage_usage_bytes: about.storageQuota?.usage ? Number(about.storageQuota.usage) : null,
        enabled: true, status: "connected", last_checked_at: new Date().toISOString(),
        last_error: null, created_by: stateRow.initiated_by,
      }, { onConflict: "google_subject" });
      if (saveError) throw saveError;
      return Response.redirect(appUrl() + "/?storage_connected=1", 302);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Google Drive connection failed.";
      return Response.redirect(appUrl() + "/?storage_error=" + encodeURIComponent(message), 302);
    }
  }
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return json({ success: false, error: "Login session required." }, 401);
  const caller = createClient(supabaseUrl, anon, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await caller.auth.getUser();
  if (authError || !authData.user) return json({ success: false, error: "Could not verify login session." }, 401);
  // Authenticated public-post media upload. Private files and Reels remain in their existing private Supabase buckets.
  if (req.method === "POST" && url.searchParams.get("action") === "upload") {
    try {
      const visibility = req.headers.get("x-visibility") || "public";
      if (visibility !== "public") return json({ success: false, fallback: true, error: "Private uploads stay in Supabase Storage." }, 409);
      const fileName = (req.headers.get("x-file-name") || "upload.bin").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120);
      const mimeType = req.headers.get("Content-Type") || "application/octet-stream";
      const expectedSize = Number(req.headers.get("x-file-size") || "0");
      const checksum = req.headers.get("x-file-sha256") || null;
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (!bytes.length || bytes.length > 25 * 1024 * 1024 || (expectedSize && expectedSize !== bytes.length)) {
        return json({ success: false, fallback: true, error: "File size is invalid or exceeds 25 MB." }, 413);
      }
      const { data: pool, error: poolError } = await admin.from("storage_drive_accounts")
        .select("id,drive_email,encrypted_refresh_token,encrypted_access_token,token_expires_at,storage_limit_bytes,storage_usage_bytes,priority")
        .eq("enabled", true).eq("status", "connected").order("priority", { ascending: true });
      if (poolError) throw poolError;
      const candidates = (pool || []).filter((a: any) =>
        a.storage_limit_bytes && a.storage_usage_bytes !== null &&
        Number(a.storage_limit_bytes) - Number(a.storage_usage_bytes) > bytes.length + 20 * 1024 * 1024
      ).sort((a: any, b: any) =>
        (Number(b.storage_limit_bytes) - Number(b.storage_usage_bytes)) -
        (Number(a.storage_limit_bytes) - Number(a.storage_usage_bytes))
      );
      if (!candidates.length) return json({ success: false, fallback: true, error: "No connected Drive has enough available space. Using Supabase Storage fallback." }, 503);

      let lastFailure = "No eligible Google Drive account.";
      for (const account of candidates as any[]) {
        try {
          let accessToken = await decrypt(account.encrypted_access_token);
          if (!account.token_expires_at || new Date(account.token_expires_at).getTime() < Date.now() + 60000) {
            const refreshToken = await decrypt(account.encrypted_refresh_token);
            const refreshResponse = await fetch("https://oauth2.googleapis.com/token", {
              method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
              body: new URLSearchParams({
                client_id: Deno.env.get("GOOGLE_CLIENT_ID") || "",
                client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET") || "",
                refresh_token: refreshToken, grant_type: "refresh_token",
              }),
            });
            const refreshed = await refreshResponse.json();
            if (!refreshResponse.ok || !refreshed.access_token) throw new Error("Drive token refresh failed.");
            accessToken = refreshed.access_token;
            await admin.from("storage_drive_accounts").update({
              encrypted_access_token: await encrypt(accessToken),
              token_expires_at: new Date(Date.now() + Number(refreshed.expires_in || 3600) * 1000).toISOString(),
            }).eq("id", account.id);
          }
          const boundary = "justiceulm_" + crypto.randomUUID().replace(/-/g, "");
          const metadata = { name: fileName, mimeType };
          const prefix = new TextEncoder().encode(
            "--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
            JSON.stringify(metadata) + "\r\n--" + boundary + "\r\nContent-Type: " + mimeType + "\r\n\r\n"
          );
          const suffix = new TextEncoder().encode("\r\n--" + boundary + "--");
          const payload = new Uint8Array(prefix.length + bytes.length + suffix.length);
          payload.set(prefix, 0); payload.set(bytes, prefix.length); payload.set(suffix, prefix.length + bytes.length);
          const driveResponse = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,webViewLink", {
            method: "POST",
            headers: { Authorization: "Bearer " + accessToken, "Content-Type": "multipart/related; boundary=" + boundary },
            body: payload,
          });
          const driveFile = await driveResponse.json();
          if (!driveResponse.ok || !driveFile.id) { const detail = String(driveFile?.error?.message || driveFile?.error?.errors?.[0]?.message || JSON.stringify(driveFile) || "Google Drive API rejected the upload."); throw new Error("Google Drive upload failed (" + driveResponse.status + "): " + detail.slice(0, 240)); }
          const permissionResponse = await fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(driveFile.id) + "/permissions", {
            method: "POST", headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
            body: JSON.stringify({ type: "anyone", role: "reader" }),
          });
          if (!permissionResponse.ok) {
            await fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(driveFile.id), { method: "DELETE", headers: { Authorization: "Bearer " + accessToken } });
            throw new Error("Could not apply public media permission to the uploaded file.");
          }
          const { data: stored, error: storeError } = await admin.from("storage_file_objects").insert({
            owner_user_id: authData.user.id, drive_account_id: account.id, provider: "google_drive",
            bucket: "google_drive_public_media", object_path: fileName, external_file_id: driveFile.id,
            mime_type: mimeType, size_bytes: bytes.length, checksum_sha256: checksum,
            visibility: "public", upload_status: "complete",
          }).select("id").single();
          if (storeError) {
            await fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(driveFile.id), { method: "DELETE", headers: { Authorization: "Bearer " + accessToken } });
            throw storeError;
          }
          const aboutResponse = await fetch("https://www.googleapis.com/drive/v3/about?fields=storageQuota", { headers: { Authorization: "Bearer " + accessToken } });
          const about = aboutResponse.ok ? await aboutResponse.json() : {};
          await admin.from("storage_drive_accounts").update({
            storage_limit_bytes: about.storageQuota?.limit ? Number(about.storageQuota.limit) : account.storage_limit_bytes,
            storage_usage_bytes: about.storageQuota?.usage ? Number(about.storageQuota.usage) : Number(account.storage_usage_bytes) + bytes.length,
            last_checked_at: new Date().toISOString(), last_error: null,
          }).eq("id", account.id);
          return json({
            success: true, provider: "google_drive", accountId: account.id, fileObjectId: stored.id,
            fileId: driveFile.id, mediaUrl: "https://drive.google.com/uc?export=download&id=" + encodeURIComponent(driveFile.id),
            message: "Public media stored in " + account.drive_email,
          });
        } catch (uploadError) {
          lastFailure = uploadError instanceof Error ? uploadError.message : "Drive upload failed.";
          await admin.from("storage_drive_accounts").update({ last_error: lastFailure }).eq("id", account.id);
        }
      }
      return json({ success: false, fallback: false, error: lastFailure }, 503);
    } catch (uploadError) {
      return json({ success: false, fallback: false, error: uploadError instanceof Error ? uploadError.message : "Drive upload failed." }, 503);
    }
  }
  const { data: allowed, error: roleError } = await caller.rpc("is_ad_center_admin");
  if (roleError || allowed !== true) return json({ success: false, error: "Administrator permission required." }, 403);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ success: false, error: "Invalid request body." }, 400); }
  const action = String(body.action || "");
  try {
    if (action === "status") {
      const configured = !!(Deno.env.get("GOOGLE_CLIENT_ID") && Deno.env.get("GOOGLE_CLIENT_SECRET") && Deno.env.get("STORAGE_TOKEN_ENCRYPTION_KEY"));
      const { data, error } = await admin.from("storage_drive_accounts")
        .select("id,drive_email,display_name,storage_limit_bytes,storage_usage_bytes,enabled,status,priority,last_checked_at,last_error,created_at")
        .order("priority", { ascending: true }).order("created_at", { ascending: true });
      if (error) throw error;
      return json({ success: true, configured, redirectUri: redirectUri(), accounts: data || [] });
    }
    if (action === "oauth_start") {
      if (!Deno.env.get("GOOGLE_CLIENT_ID") || !Deno.env.get("GOOGLE_CLIENT_SECRET") || !Deno.env.get("STORAGE_TOKEN_ENCRYPTION_KEY")) {
        return json({ success: false, error: "Google OAuth secrets are not configured yet. Add the required secrets in Supabase first." }, 409);
      }
      const state = b64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
      const { error } = await admin.from("storage_drive_oauth_states").insert({
        state_hash: await sha256(state), initiated_by: authData.user.id,
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      });
      if (error) throw error;
      const params = new URLSearchParams({
        client_id: Deno.env.get("GOOGLE_CLIENT_ID")!, redirect_uri: redirectUri(),
        response_type: "code", access_type: "offline", prompt: "consent",
        include_granted_scopes: "true", state,
        scope: "openid email profile https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.metadata.readonly",
      });
      return json({ success: true, authUrl: "https://accounts.google.com/o/oauth2/v2/auth?" + params.toString() });
    }
    if (action === "toggle") {
      const id = String(body.accountId || "");
      const enabled = body.enabled === true;
      const { error } = await admin.from("storage_drive_accounts").update({
        enabled, status: enabled ? "connected" : "disabled", updated_at: new Date().toISOString(),
      }).eq("id", id);
      if (error) throw error;
      return json({ success: true, message: enabled ? "Drive enabled." : "Drive disabled." });
    }
    if (action === "remove") {
      const id = String(body.accountId || "");
      const { error } = await admin.from("storage_drive_accounts").delete().eq("id", id);
      if (error) throw error;
      return json({ success: true, message: "Drive account disconnected. Existing remote files are not deleted." });
    }
    if (action === "refresh") {
      const id = String(body.accountId || "");
      const { data: account, error: readError } = await admin.from("storage_drive_accounts")
        .select("id,encrypted_refresh_token").eq("id", id).maybeSingle();
      if (readError) throw readError;
      if (!account) return json({ success: false, error: "Drive account not found." }, 404);
      const refreshToken = await decrypt(account.encrypted_refresh_token);
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: Deno.env.get("GOOGLE_CLIENT_ID") || "", client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET") || "", refresh_token: refreshToken, grant_type: "refresh_token" }),
      });
      const tokens = await tokenResponse.json();
      if (!tokenResponse.ok || !tokens.access_token) {
        await admin.from("storage_drive_accounts").update({ status: "needs_reauth", last_error: tokens.error_description || tokens.error || "Token refresh failed.", updated_at: new Date().toISOString() }).eq("id", id);
        return json({ success: false, error: "Google authorization expired. Reconnect this Drive account." }, 409);
      }
      const aboutResponse = await fetch("https://www.googleapis.com/drive/v3/about?fields=user,storageQuota", { headers: { Authorization: "Bearer " + tokens.access_token } });
      const about = aboutResponse.ok ? await aboutResponse.json() : {};
      const { error } = await admin.from("storage_drive_accounts").update({
        encrypted_access_token: await encrypt(tokens.access_token),
        token_expires_at: new Date(Date.now() + Number(tokens.expires_in || 3600) * 1000).toISOString(),
        storage_limit_bytes: about.storageQuota?.limit ? Number(about.storageQuota.limit) : null,
        storage_usage_bytes: about.storageQuota?.usage ? Number(about.storageQuota.usage) : null,
        status: "connected", last_checked_at: new Date().toISOString(), last_error: null, updated_at: new Date().toISOString(),
      }).eq("id", id);
      if (error) throw error;
      return json({ success: true, message: "Drive connection and quota refreshed." });
    }
    return json({ success: false, error: "Unknown storage action." }, 400);
  } catch (error) {
    console.error("drive-storage error", error instanceof Error ? error.stack || error.message : error);
    return json({ success: false, error: error instanceof Error ? error.message : "Storage operation failed." }, 500);
  }
});