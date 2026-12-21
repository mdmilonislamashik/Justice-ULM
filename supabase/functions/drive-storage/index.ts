import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, range, content-range, x-upload-id, x-file-name, x-file-size, x-file-sha256, x-visibility",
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
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const unb64url = (value: string) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4)), x => x.charCodeAt(0));
async function ticketKey() {
  const bytes = unb64(Deno.env.get("STORAGE_TOKEN_ENCRYPTION_KEY") || "");
  if (bytes.length !== 32) throw new Error("Storage signing key is unavailable.");
  return crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}
async function makeTicket(fileObjectId: string, viewerId: string, allowAdmin = false) {
  const payload = b64url(new TextEncoder().encode(JSON.stringify({ f: fileObjectId, v: viewerId, e: Date.now() + (allowAdmin ? 5 : 15) * 60_000, a: allowAdmin })));
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", await ticketKey(), new TextEncoder().encode(payload)));
  return payload + "." + b64url(signature);
}
async function readTicket(token: string) {
  const [payload, signature] = token.split(".");
  if (!payload || !signature || token.split(".").length !== 2) throw new Error("Media link is invalid.");
  if (!await crypto.subtle.verify("HMAC", await ticketKey(), unb64url(signature), new TextEncoder().encode(payload))) throw new Error("Media link signature is invalid.");
  const data = JSON.parse(new TextDecoder().decode(unb64url(payload)));
  if (!data.f || !data.v || !Number.isFinite(data.e) || data.e < Date.now()) throw new Error("Media link expired.");
  return data as { f: string; v: string; e: number; a?: boolean };
}
async function driveAccessToken(admin: any, account: any): Promise<string> {
  if (!account?.id || !account.encrypted_refresh_token) throw new Error("Google Drive account has no refresh token. Reconnect this Drive account.");
  const expiresAt = account.token_expires_at ? new Date(account.token_expires_at).getTime() : 0;
  if (account.encrypted_access_token && expiresAt > Date.now() + 90_000) {
    return await decrypt(account.encrypted_access_token);
  }
  const refreshToken = await decrypt(account.encrypted_refresh_token);
  const clientId = Deno.env.get("GOOGLE_CLIENT_ID") || "";
  const clientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET") || "";
  if (!clientId || !clientSecret) throw new Error("Google Drive OAuth credentials are not configured.");
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const tokens = await response.json();
  if (!response.ok || !tokens.access_token) {
    const reason = String(tokens.error_description || tokens.error || "token refresh failed");
    await admin.from("storage_drive_accounts").update({ status: "error", enabled: false, last_error: reason }).eq("id", account.id);
    throw new Error("Google Drive access token refresh failed: " + reason);
  }
  const expiresIn = Number(tokens.expires_in || 3600);
  const encryptedAccessToken = await encrypt(tokens.access_token);
  const { error } = await admin.from("storage_drive_accounts").update({
    encrypted_access_token: encryptedAccessToken,
    token_expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
    status: "connected",
    enabled: true,
    last_checked_at: new Date().toISOString(),
    last_error: null,
  }).eq("id", account.id);
  if (error) throw new Error("Could not save refreshed Google Drive token: " + error.message);
  return tokens.access_token as string;
}

async function canViewMedia(admin: any, fileObject: any, viewerId: string, allowAdmin = false) {
  if (!fileObject || !["google_drive", "supabase"].includes(fileObject.provider) || fileObject.upload_status !== "complete") return false;
  if (fileObject.provider === "supabase" && (!["reels-private", "post-media"].includes(String(fileObject.bucket || "")) || !fileObject.object_path)) return false;
  if (allowAdmin) return true;
  if (fileObject.owner_user_id === viewerId) return true;
  if (fileObject.related_entity_type !== "post" && fileObject.related_entity_type !== "reel") return false;
  const { data: post, error } = await admin.from("posts")
    .select("id,user_id,visibility,is_reel,moderation_hold,archived_at,trashed_at")
    .eq("id", fileObject.related_entity_id).maybeSingle();
  if (error || !post || post.user_id !== fileObject.owner_user_id || post.moderation_hold || post.archived_at || post.trashed_at) return false;
  if ((post.is_reel && fileObject.related_entity_type !== "reel") || (!post.is_reel && fileObject.related_entity_type !== "post")) return false;

  const { data: profile, error: profileError } = await admin.from("profiles")
    .select("profile_locked,is_active,admin_deleted_at,admin_banned_until")
    .eq("id", post.user_id).maybeSingle();
  if (profileError || !profile || !profile.is_active || profile.admin_deleted_at ||
      (profile.admin_banned_until && new Date(profile.admin_banned_until).getTime() > Date.now())) return false;

  if (viewerId !== "__public__") {
    const { data: blockA, error: blockAError } = await admin.from("user_blocks").select("blocker_id")
      .eq("blocker_id", viewerId).eq("blocked_user_id", post.user_id).maybeSingle();
    const { data: blockB, error: blockBError } = await admin.from("user_blocks").select("blocker_id")
      .eq("blocker_id", post.user_id).eq("blocked_user_id", viewerId).maybeSingle();
    if (blockAError || blockBError || blockA || blockB) return false;
  }

  const { data: friendA, error: friendAError } = await admin.from("friend_requests").select("sender_id")
    .eq("status", "accepted").eq("sender_id", viewerId).eq("recipient_id", post.user_id).maybeSingle();
  if (friendAError) return false;
  const { data: friendB, error: friendBError } = friendA ? { data: null, error: null } : await admin.from("friend_requests").select("sender_id")
    .eq("status", "accepted").eq("sender_id", post.user_id).eq("recipient_id", viewerId).maybeSingle();
  if (friendBError) return false;
  const acceptedFriend = !!friendA || !!friendB;
  if (profile.profile_locked && !acceptedFriend) return false;

  if (viewerId === "__public__") return post.visibility === "public";
  if (post.visibility === "public") return true;
  if (post.visibility === "private") return false;
  if (post.visibility !== "followers") return false;
  if (acceptedFriend) return true;
  if (post.is_reel || !profile.profile_locked) {
    const { data: follow, error: followError } = await admin.from("follows").select("follower_id")
      .eq("follower_id", viewerId).eq("following_id", post.user_id).maybeSingle();
    return !followError && !!follow;
  }
  return false;
}
const appUrl = () => (Deno.env.get("APP_BASE_URL") || "https://justice-ulm.vercel.app").replace(/\/$/, "");

// Short-lived in-memory cache avoids repeating the account lookup for each video byte-range request.
// The five-second TTL bounds the delay before an administrator disabling an account takes effect.
const driveAccountCache = new Map<string, { expiresAt: number; account: any }>();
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
  if (req.method === "GET" && url.searchParams.get("action") === "media") {
    try {
      const ticket = await readTicket(url.searchParams.get("ticket") || "");
      const { data: fileObject, error: fileError } = await admin.from("storage_file_objects").select("id,owner_user_id,drive_account_id,provider,bucket,object_path,external_file_id,mime_type,visibility,upload_status,related_entity_type,related_entity_id").eq("id", ticket.f).maybeSingle();
      if (fileError || !fileObject || !(await canViewMedia(admin, fileObject, ticket.v, ticket.a === true))) return new Response("Media access denied.", { status: 403, headers: { "Cache-Control": "no-store" } });
      if (fileObject.provider === "supabase") {
        const { data: signed, error: signError } = await admin.storage.from(String(fileObject.bucket)).createSignedUrl(String(fileObject.object_path), 60);
        if (signError || !signed?.signedUrl) return new Response("Stored media unavailable.", { status: 404, headers: { "Cache-Control": "no-store" } });
        const upstreamHeaders: Record<string, string> = {};
        const range = req.headers.get("Range"); if (range) upstreamHeaders.Range = range;
        const upstream = await fetch(signed.signedUrl, { headers: upstreamHeaders });
        if (!upstream.ok && upstream.status !== 206) return new Response("Stored media fetch failed.", { status: upstream.status, headers: { "Cache-Control": "no-store" } });
        const responseHeaders = new Headers({ "Content-Type": fileObject.mime_type || "application/octet-stream", "Cache-Control": "private, max-age=120", "Accept-Ranges": "bytes", "Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges" });
        for (const key of ["Content-Length", "Content-Range"]) { const value = upstream.headers.get(key); if (value) responseHeaders.set(key, value); }
        return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
      }
      const accountCacheKey = String(fileObject.drive_account_id || "");
      const cachedAccount = driveAccountCache.get(accountCacheKey);
      let account: any = cachedAccount && cachedAccount.expiresAt > Date.now() ? cachedAccount.account : null;
      let accountError: any = null;
      if (!account) {
        const accountResult = await admin.from("storage_drive_accounts").select("id,encrypted_access_token,encrypted_refresh_token,token_expires_at").eq("id", fileObject.drive_account_id).eq("enabled", true).eq("status", "connected").maybeSingle();
        account = accountResult.data;
        accountError = accountResult.error;
        if (!accountError && account) driveAccountCache.set(accountCacheKey, { expiresAt: Date.now() + 5_000, account });
      }
      if (accountError || !account) return new Response("Drive account unavailable.", { status: 503 });
      let accessToken = account.encrypted_access_token ? await decrypt(account.encrypted_access_token) : "";
      if (!account.token_expires_at || new Date(account.token_expires_at).getTime() < Date.now() + 60_000) {
        const refreshToken = await decrypt(account.encrypted_refresh_token);
        const refreshedResponse = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: Deno.env.get("GOOGLE_CLIENT_ID") || "", client_secret: Deno.env.get("GOOGLE_CLIENT_SECRET") || "", refresh_token: refreshToken, grant_type: "refresh_token" }) });
        const refreshed = await refreshedResponse.json();
        if (!refreshedResponse.ok || !refreshed.access_token) throw new Error("Google Drive access token refresh failed.");
        accessToken = refreshed.access_token;
        const encryptedAccessToken = await encrypt(accessToken);
        const tokenExpiresAt = new Date(Date.now() + Number(refreshed.expires_in || 3600) * 1000).toISOString();
        const { error: tokenSaveError } = await admin.from("storage_drive_accounts").update({ encrypted_access_token: encryptedAccessToken, token_expires_at: tokenExpiresAt }).eq("id", account.id);
        if (tokenSaveError) throw new Error("Google Drive access token could not be saved.");
        account = { ...account, encrypted_access_token: encryptedAccessToken, token_expires_at: tokenExpiresAt };
        driveAccountCache.set(accountCacheKey, { expiresAt: Date.now() + 5_000, account });
      }
      const headers: Record<string, string> = { Authorization: "Bearer " + accessToken };
      const range = req.headers.get("Range"); if (range) headers.Range = range;
      const upstream = await fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(fileObject.external_file_id) + "?alt=media", { headers });
      if (!upstream.ok && upstream.status !== 206) return new Response("Google Drive media fetch failed.", { status: upstream.status });
      const responseHeaders = new Headers({ "Content-Type": fileObject.mime_type || "application/octet-stream", "Cache-Control": "private, max-age=120", "Accept-Ranges": "bytes", "Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges" });
      for (const key of ["Content-Length", "Content-Range"]) { const value = upstream.headers.get(key); if (value) responseHeaders.set(key, value); }
      return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
    } catch (error) { return new Response(error instanceof Error ? error.message : "Media unavailable.", { status: 401, headers: { "Cache-Control": "no-store" } }); }
  }
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);
  const authorizationHeader = (req.headers.get("Authorization") || "").trim();
  const bearerMatch = authorizationHeader.match(/^Bearer\s+(\S+)$/i);
  const authorization = bearerMatch ? \`Bearer \${bearerMatch[1]}\` : "";
  // Anonymous media tickets are restricted to explicitly public, fully linked posts/Reels.
  // The media endpoint rechecks the same audience policy on every request and never exposes a Drive URL.
  if (!authorization.startsWith("Bearer ")) {
    let publicBody: Record<string, unknown> = {};
    try { publicBody = await req.clone().json(); } catch {}
    if (publicBody.action !== "media_ticket") return json({ success: false, error: "Login session required." }, 401);
    const fileObjectId = String(publicBody.file_object_id || "");
    if (!/^[0-9a-f-]{36}$/i.test(fileObjectId)) return json({ success: false, error: "Media reference is invalid." }, 400);
    const { data: fileObject, error: fileError } = await admin.from("storage_file_objects")
      .select("id,owner_user_id,provider,bucket,object_path,visibility,upload_status,related_entity_type,related_entity_id,external_file_id")
      .eq("id", fileObjectId).maybeSingle();
    if (fileError) return json({ success: false, error: "Media record could not be checked." }, 500);
    if (!fileObject) return json({ success: false, error: "Media record was not found." }, 404);
    if (!(await canViewMedia(admin, fileObject, "__public__"))) return json({ success: false, error: "This media is not public or you do not have permission to view it." }, 403);
    const ticket = await makeTicket(fileObjectId, "__public__");
    return json({ success: true, mediaUrl: supabaseUrl + "/functions/v1/drive-storage?action=media&ticket=" + encodeURIComponent(ticket) });
  }
  const caller = createClient(supabaseUrl, anon, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await caller.auth.getUser();
  if (authError || !authData.user) return json({ success: false, error: "Could not verify login session." }, 401);
  // Resumable uploads keep each request below the Edge Function body limit.
  if (req.method === "POST" && url.searchParams.get("action") === "upload_init") {
    try {
      await admin.from("storage_drive_upload_sessions").delete().lt("expires_at", new Date().toISOString());
      const visibility = req.headers.get("x-visibility") || "public";
      const fileName = (req.headers.get("x-file-name") || "upload.bin").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120);
      const mimeType = req.headers.get("Content-Type") || "application/octet-stream";
      const sizeBytes = Number(req.headers.get("x-file-size") || "0");
      const checksum = req.headers.get("x-file-sha256") || null;
      if (!["public", "followers", "private"].includes(visibility)) return json({ success: false, error: "Visibility value is invalid." }, 400);
      if (!Number.isSafeInteger(sizeBytes) || sizeBytes <= 0 || sizeBytes > 1024 * 1024 * 1024) return json({ success: false, error: "File size must be between 1 byte and 1 GB." }, 413);
      const { data: pool, error: poolError } = await admin.from("storage_drive_accounts")
        .select("id,drive_email,encrypted_refresh_token,encrypted_access_token,token_expires_at,storage_limit_bytes,storage_usage_bytes,priority")
        .eq("enabled", true).eq("status", "connected").order("priority", { ascending: true });
      if (poolError) throw poolError;
      const candidates = (pool || []).filter((account: any) =>
        account.storage_limit_bytes && account.storage_usage_bytes !== null &&
        Number(account.storage_limit_bytes) - Number(account.storage_usage_bytes) > sizeBytes + 20 * 1024 * 1024
      ).sort((a: any, b: any) =>
        (Number(b.storage_limit_bytes) - Number(b.storage_usage_bytes)) -
        (Number(a.storage_limit_bytes) - Number(a.storage_usage_bytes))
      );
      if (!candidates.length) return json({ success: false, error: "No connected Google Drive has enough available space." }, 503);
      let lastFailure = "No eligible Google Drive account.";
      for (const account of candidates as any[]) {
        try {
          const accessToken = await driveAccessToken(admin, account);
          const start = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size", {
            method: "POST",
            headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": mimeType, "X-Upload-Content-Length": String(sizeBytes) },
            body: JSON.stringify({ name: fileName, mimeType }),
          });
          if (!start.ok) throw new Error("Google Drive resumable session failed (" + start.status + "): " + (await start.text()).slice(0, 180));
          const sessionUrl = start.headers.get("Location");
          if (!sessionUrl || !sessionUrl.startsWith("https://www.googleapis.com/upload/drive/")) throw new Error("Google Drive did not return a valid resumable session URL.");
          const { data: sessionRow, error: sessionError } = await admin.from("storage_drive_upload_sessions").insert({
            owner_user_id: authData.user.id, drive_account_id: account.id, encrypted_session_url: await encrypt(sessionUrl),
            file_name: fileName, mime_type: mimeType, size_bytes: sizeBytes, checksum_sha256: checksum, visibility,
            next_offset: 0, expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          }).select("id").single();
          if (sessionError) throw sessionError;
          return json({ success: true, uploadId: sessionRow.id, chunkSize: 4 * 1024 * 1024, provider: "google_drive" }, 201);
        } catch (error) {
          lastFailure = error instanceof Error ? error.message : "Could not start Google Drive upload.";
          await admin.from("storage_drive_accounts").update({ last_error: lastFailure }).eq("id", account.id);
        }
      }
      return json({ success: false, error: lastFailure }, 503);
    } catch (error) {
      return json({ success: false, error: error instanceof Error ? error.message : "Could not start resumable upload." }, 503);
    }
  }
  if (req.method === "POST" && url.searchParams.get("action") === "upload_status") {
    try {
      const statusBody = await req.json();
      const uploadId = String(statusBody.upload_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(uploadId)) return json({ success: false, error: "Upload session ID is invalid." }, 400);
      const { data: sessionRow, error: statusError } = await admin.from("storage_drive_upload_sessions")
        .select("id,owner_user_id,size_bytes,next_offset,expires_at,completed_file_object_id,visibility")
        .eq("id", uploadId).maybeSingle();
      if (statusError) throw statusError;
      if (!sessionRow || sessionRow.owner_user_id !== authData.user.id) return json({ success: false, error: "Upload session not found." }, 404);
      if (sessionRow.completed_file_object_id) return json({ success: true, complete: true, fileObjectId: sessionRow.completed_file_object_id, nextOffset: Number(sessionRow.size_bytes) });
      if (new Date(sessionRow.expires_at).getTime() < Date.now()) return json({ success: false, error: "Upload session expired." }, 410);
      return json({
        success: true,
        complete: !!sessionRow.completed_file_object_id,
        fileObjectId: sessionRow.completed_file_object_id || null,
        nextOffset: Number(sessionRow.next_offset || 0),
        sizeBytes: Number(sessionRow.size_bytes),
        visibility: sessionRow.visibility,
      });
    } catch (error) {
      return json({ success: false, error: error instanceof Error ? error.message : "Could not read upload status." }, 400);
    }
  }
  if (req.method === "POST" && url.searchParams.get("action") === "upload_chunk") {
    try {
      const uploadId = req.headers.get("x-upload-id") || "";
      const range = req.headers.get("Content-Range") || "";
      const match = range.match(/^bytes (\d+)-(\d+)\/(\d+)$/);
      if (!/^[0-9a-f-]{36}$/i.test(uploadId) || !match) return json({ success: false, error: "Upload session or byte range is invalid." }, 400);
      const start = Number(match[1]), end = Number(match[2]), total = Number(match[3]);
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (!bytes.length || bytes.length > 4 * 1024 * 1024 || end < start || end - start + 1 !== bytes.length || end >= total) return json({ success: false, error: "Upload chunk size or byte range is invalid." }, 400);
      const { data: sessionRow, error: sessionError } = await admin.from("storage_drive_upload_sessions")
        .select("id,owner_user_id,drive_account_id,encrypted_session_url,file_name,mime_type,size_bytes,checksum_sha256,visibility,next_offset,expires_at,completed_file_object_id")
        .eq("id", uploadId).maybeSingle();
      if (sessionError) throw sessionError;
      if (!sessionRow || sessionRow.owner_user_id !== authData.user.id) return json({ success: false, error: "Upload session not found." }, 404);
      if (new Date(sessionRow.expires_at).getTime() < Date.now()) {
        await admin.from("storage_drive_upload_sessions").delete().eq("id", uploadId);
        return json({ success: false, error: "Upload session expired. Start the upload again." }, 410);
      }
      if (total !== Number(sessionRow.size_bytes) || start !== Number(sessionRow.next_offset)) return json({ success: false, error: "Upload chunk is out of order. Resume from the last confirmed byte." }, 409);
      const { data: account, error: accountError } = await admin.from("storage_drive_accounts")
        .select("id,encrypted_access_token,encrypted_refresh_token,token_expires_at,storage_limit_bytes,storage_usage_bytes")
        .eq("id", sessionRow.drive_account_id).eq("enabled", true).eq("status", "connected").maybeSingle();
      if (accountError || !account) return json({ success: false, error: "Google Drive account is unavailable." }, 503);
      const accessToken = await driveAccessToken(admin, account);
      const sessionUrl = await decrypt(sessionRow.encrypted_session_url);
      const upstream = await fetch(sessionUrl, { method: "PUT", headers: { Authorization: "Bearer " + accessToken, "Content-Length": String(bytes.length), "Content-Range": range }, body: bytes });
      if (upstream.status === 308) {
        const receivedMatch = (upstream.headers.get("Range") || "").match(/bytes=0-(\d+)/);
        const nextOffset = receivedMatch ? Number(receivedMatch[1]) + 1 : 0;
        if (nextOffset !== end + 1) return json({ success: false, error: "Google Drive acknowledged an unexpected byte range." }, 502);
        const { data: updated, error: updateError } = await admin.from("storage_drive_upload_sessions")
          .update({ next_offset: nextOffset }).eq("id", uploadId).eq("owner_user_id", authData.user.id).eq("next_offset", start).select("id").maybeSingle();
        if (updateError) throw updateError;
        if (!updated) return json({ success: false, error: "Upload session changed. Refresh and resume." }, 409);
        return json({ success: true, complete: false, nextOffset });
      }
      if (upstream.status !== 200 && upstream.status !== 201) return json({ success: false, error: "Google Drive chunk upload failed (" + upstream.status + "): " + (await upstream.text()).slice(0, 180) }, 502);
      if (end + 1 !== total) return json({ success: false, error: "Google Drive finalized before all bytes were sent." }, 502);
      const driveFile = await upstream.json();
      if (!driveFile?.id) return json({ success: false, error: "Google Drive did not confirm the completed file." }, 502);
      const { data: stored, error: storeError } = await admin.from("storage_file_objects").insert({
        owner_user_id: authData.user.id, drive_account_id: account.id, provider: "google_drive",
        bucket: "google_drive_private_media", object_path: sessionRow.file_name, external_file_id: driveFile.id,
        mime_type: sessionRow.mime_type, size_bytes: total, checksum_sha256: sessionRow.checksum_sha256,
        visibility: sessionRow.visibility, upload_status: "complete",
      }).select("id").single();
      if (storeError) {
        await fetch("https://www.googleapis.com/drive/v3/files/" + encodeURIComponent(driveFile.id), { method: "DELETE", headers: { Authorization: "Bearer " + accessToken } });
        throw storeError;
      }
      const aboutResponse = await fetch("https://www.googleapis.com/drive/v3/about?fields=storageQuota", { headers: { Authorization: "Bearer " + accessToken } });
      const about = aboutResponse.ok ? await aboutResponse.json() : {};
      await admin.from("storage_drive_accounts").update({
        storage_limit_bytes: about.storageQuota?.limit ? Number(about.storageQuota.limit) : account.storage_limit_bytes,
        storage_usage_bytes: about.storageQuota?.usage ? Number(about.storageQuota.usage) : Number(account.storage_usage_bytes || 0) + total,
        last_checked_at: new Date().toISOString(), last_error: null,
      }).eq("id", account.id);
      const { error: completionError } = await admin.from("storage_drive_upload_sessions")
        .update({ completed_file_object_id: stored.id, next_offset: total })
        .eq("id", uploadId).eq("owner_user_id", authData.user.id);
      if (completionError) throw completionError;
      return json({ success: true, complete: true, fileObjectId: stored.id, fileId: driveFile.id, provider: "google_drive", nextOffset: total });
    } catch (error) {
      return json({ success: false, error: error instanceof Error ? error.message : "Upload chunk failed." }, 503);
    }
  }
  // Authenticated public-post media upload. Private files and Reels remain in their existing private Supabase buckets.
  if (req.method === "POST" && url.searchParams.get("action") === "upload") {
    try {
      const visibility = req.headers.get("x-visibility") || "public";
      if (!["public", "followers", "private"].includes(visibility)) return json({ success: false, error: "Visibility value is invalid." }, 400);
      const fileName = (req.headers.get("x-file-name") || "upload.bin").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120);
      const mimeType = req.headers.get("Content-Type") || "application/octet-stream";
      const expectedSize = Number(req.headers.get("x-file-size") || "0");
      const checksum = req.headers.get("x-file-sha256") || null;
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (!bytes.length || bytes.length > 25 * 1024 * 1024 || (expectedSize && expectedSize !== bytes.length)) {
        return json({ success: false, fallback: false, error: "File size is invalid or exceeds 25 MB." }, 413);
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
      if (!candidates.length) return json({ success: false, fallback: false, error: "No connected Drive has enough available space. No fallback storage was used." }, 503);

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
          // All Drive media stays private. Visibility is enforced by signed tickets and live access checks.
          const { data: stored, error: storeError } = await admin.from("storage_file_objects").insert({
            owner_user_id: authData.user.id, drive_account_id: account.id, provider: "google_drive",
            bucket: "google_drive_private_media", object_path: fileName, external_file_id: driveFile.id,
            mime_type: mimeType, size_bytes: bytes.length, checksum_sha256: checksum,
            visibility, upload_status: "complete",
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
            fileId: driveFile.id, mediaUrl: null,
            message: visibility + " media stored in " + account.drive_email,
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
  if (req.method === "POST") {
    let mediaBody: Record<string, unknown> = {};
    try { mediaBody = await req.clone().json(); } catch {}
    if (mediaBody.action === "link_media") {
      const fileObjectId = String(mediaBody.file_object_id || "");
      const postId = String(mediaBody.post_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(fileObjectId) || !/^[0-9a-f-]{36}$/i.test(postId)) return json({ success: false, error: "Media or post reference is invalid." }, 400);
      const { data: fileObject, error: fileError } = await admin.from("storage_file_objects").select("id,owner_user_id,provider,upload_status").eq("id", fileObjectId).maybeSingle();
      if (fileError || !fileObject || fileObject.owner_user_id !== authData.user.id || fileObject.provider !== "google_drive" || fileObject.upload_status !== "complete") return json({ success: false, error: "Uploaded media ownership could not be verified." }, 403);
      const { data: post, error: postError } = await admin.from("posts").select("id,user_id,is_reel").eq("id", postId).maybeSingle();
      if (postError || !post || post.user_id !== authData.user.id || post.is_reel) return json({ success: false, error: "Post ownership could not be verified." }, 403);
      const { error: linkError } = await admin.from("storage_file_objects").update({ related_entity_type: "post", related_entity_id: postId, content_kind: "media" }).eq("id", fileObjectId);
      if (linkError) throw linkError;
      return json({ success: true });
    }
    if (mediaBody.action === "media_ticket") {
      let fileObjectId = String(mediaBody.file_object_id || "");
      const driveFileId = String(mediaBody.drive_file_id || "");
      const postId = String(mediaBody.post_id || "");
      if (driveFileId && !fileObjectId) {
        if (!/^[A-Za-z0-9_-]{10,200}$/.test(driveFileId)) return json({ success: false, error: "Drive media reference is invalid." }, 400);
        const { data: matched, error: matchError } = await admin.from("storage_file_objects").select("id,owner_user_id,provider,bucket,object_path,visibility,upload_status,related_entity_type,related_entity_id,external_file_id").eq("external_file_id", driveFileId).eq("provider", "google_drive").eq("upload_status", "complete").maybeSingle();
        if (matchError) return json({ success: false, error: "Drive media record could not be checked." }, 500);
        fileObjectId = matched?.id || "";
      }
      if (!fileObjectId && postId) {
        const { data: linked, error: linkedError } = await admin.from("storage_file_objects")
          .select("id").eq("related_entity_id", postId).eq("related_entity_type", "post").eq("provider", "supabase").eq("bucket", "post-media").eq("upload_status", "complete")
          .order("created_at", { ascending: false }).limit(1).maybeSingle();
        if (linkedError) return json({ success: false, error: "Post media record could not be checked." }, 500);
        fileObjectId = linked?.id || "";
      }
      if (!/^[0-9a-f-]{36}$/i.test(fileObjectId)) return json({ success: false, error: "Media reference is invalid." }, 400);
      const { data: fileObject, error: fileError } = await admin.from("storage_file_objects").select("id,owner_user_id,provider,visibility,upload_status,related_entity_type,related_entity_id,external_file_id").eq("id", fileObjectId).maybeSingle();
      if (fileError) return json({ success: false, error: "Media record could not be checked." }, 500);
      if (!fileObject) return json({ success: false, error: "Media record was not found." }, 404);
      // Backfill the post relationship for older Drive uploads, but only when the signed-in
      // owner proves that the post itself references this exact Drive file.
      if (postId && !fileObject.related_entity_id) {
        const { data: post, error: postError } = await admin.from("posts").select("id,user_id,media_url,is_reel,reel_media_path").eq("id", postId).maybeSingle();
        const isReel = post?.is_reel === true;
        const urlMatches = isReel
          ? post?.media_url === "drive-file:" + fileObject.id || post?.reel_media_path === String(post?.user_id) + "/drive/" + fileObject.id
          : post?.media_url === "drive-file:" + fileObject.id ||
            (!!fileObject.external_file_id && (() => { try { return new URL(post?.media_url || "").searchParams.get("id") === fileObject.external_file_id; } catch { return false; } })());
        // The database owner and exact media reference establish either a post or Reel relationship.
        // The viewer's access is checked separately below against the post audience.
        if (!postError && post && post.user_id === fileObject.owner_user_id && urlMatches) {
          const relatedType = isReel ? "reel" : "post";
          const { error: linkError } = await admin.from("storage_file_objects").update({
            related_entity_type: relatedType, related_entity_id: postId, content_kind: isReel ? "video" : "media"
          }).eq("id", fileObject.id).is("related_entity_id", null);
          if (linkError) return json({ success: false, error: "Media could not be linked securely." }, 500);
          fileObject.related_entity_type = relatedType;
          fileObject.related_entity_id = postId;
        }
      }
      const { data: adminFlag } = await caller.rpc("is_ad_center_admin");
      const allowAdmin = adminFlag === true;
      if (!(await canViewMedia(admin, fileObject, authData.user.id, allowAdmin))) return json({ success: false, error: "You do not have permission to view this media." }, 403);
      const ticket = await makeTicket(fileObjectId, authData.user.id, allowAdmin);
      return json({ success: true, mediaUrl: supabaseUrl + "/functions/v1/drive-storage?action=media&ticket=" + encodeURIComponent(ticket) });
    }
  }
  const { data: allowed, error: roleError } = await caller.rpc("is_ad_center_admin");
  if (roleError || allowed !== true) return json({ success: false, error: "Administrator permission required." }, 403);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ success: false, error: "Invalid request body." }, 400); }
  const action = String(body.action || "");
  try {
    if (action === "secure_legacy_post_media") {
      if (req.headers.get("origin") !== "https://justice-ulm.vercel.app") {
        return json({ success: false, error: "Run this one-time storage migration from the live Production site after the final frontend release. Preview environments are blocked." }, 403);
      }
      const { data: avatarBucket, error: avatarBucketError } = await admin.storage.getBucket("profile-avatars");
      if (avatarBucketError || !avatarBucket?.public) throw new Error("The public profile-avatars bucket is not ready; no post-media changes were made.");
      const { data: legacyProfiles, error: profileQueryError } = await admin.from("profiles")
        .select("id,avatar_url").like("avatar_url", "%/storage/v1/object/public/post-media/%");
      if (profileQueryError) throw profileQueryError;
      const avatarErrors: string[] = [];
      let migratedAvatars = 0;
      for (const profile of legacyProfiles || []) {
        try {
          const avatarUrl = new URL(String(profile.avatar_url || ""));
          const marker = "/storage/v1/object/public/post-media/";
          const markerIndex = avatarUrl.pathname.indexOf(marker);
          if (markerIndex < 0) throw new Error("Legacy avatar URL is invalid.");
          const objectPath = decodeURIComponent(avatarUrl.pathname.slice(markerIndex + marker.length));
          if (!objectPath.startsWith(String(profile.id) + "/")) throw new Error("Avatar ownership path does not match the profile.");
          const { data: blob, error: downloadError } = await admin.storage.from("post-media").download(objectPath);
          if (downloadError || !blob) throw new Error("Could not read the legacy avatar from post-media.");
          const ext = objectPath.split(".").pop()?.toLowerCase() || "";
          const mimeByExt: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };
          const mimeType = blob.type.startsWith("image/") ? blob.type : mimeByExt[ext] || "";
          if (!mimeType || !["image/jpeg", "image/png", "image/webp", "image/gif"].includes(mimeType)) throw new Error("Unsupported legacy avatar format.");
          const targetExt = mimeType === "image/jpeg" ? "jpg" : mimeType.split("/")[1];
          const targetPath = String(profile.id) + "/avatar-" + crypto.randomUUID() + "." + targetExt;
          const { error: uploadError } = await admin.storage.from("profile-avatars").upload(targetPath, blob, { contentType: mimeType, upsert: false, cacheControl: "3600" });
          if (uploadError) throw new Error("Could not copy the avatar to profile-avatars.");
          const publicUrl = admin.storage.from("profile-avatars").getPublicUrl(targetPath).data.publicUrl;
          const { error: updateError } = await admin.from("profiles").update({ avatar_url: publicUrl, updated_at: new Date().toISOString() })
            .eq("id", profile.id).eq("avatar_url", profile.avatar_url);
          if (updateError) {
            await admin.storage.from("profile-avatars").remove([targetPath]);
            throw new Error("Could not update the profile avatar reference.");
          }
          migratedAvatars++;
        } catch (error) {
          avatarErrors.push(String(profile.id) + ": " + (error instanceof Error ? error.message : "avatar migration failed"));
        }
      }
      if (avatarErrors.length) return json({ success: false, error: "Some legacy avatars could not be migrated. post-media remains public.", migrated_avatars: migratedAvatars, avatar_errors: avatarErrors }, 409);
      const { data: remainingAvatars, error: remainingAvatarError } = await admin.from("profiles")
        .select("id").like("avatar_url", "%/storage/v1/object/public/post-media/%");
      if (remainingAvatarError) throw remainingAvatarError;
      if ((remainingAvatars || []).length) return json({ success: false, error: "Legacy profile avatar references remain. post-media remains public.", remaining_avatars: remainingAvatars.length }, 409);
      const { data: legacyPosts, error: legacyPostsError } = await admin.from("posts")
        .select("id,media_url").like("media_url", "%/storage/v1/object/public/post-media/%");
      if (legacyPostsError) throw legacyPostsError;
      for (const post of legacyPosts || []) {
        const parsedUrl = new URL(String(post.media_url));
        const marker = "/storage/v1/object/public/post-media/";
        const markerIndex = parsedUrl.pathname.indexOf(marker);
        if (markerIndex < 0) throw new Error("A legacy post media URL could not be parsed.");
        const objectPath = decodeURIComponent(parsedUrl.pathname.slice(markerIndex + marker.length));
        const { data: linked, error: linkCheckError } = await admin.from("storage_file_objects").select("id")
          .eq("provider", "supabase").eq("bucket", "post-media").eq("object_path", objectPath)
          .eq("related_entity_type", "post").eq("related_entity_id", post.id).eq("upload_status", "complete").maybeSingle();
        if (linkCheckError || !linked) return json({ success: false, error: "A legacy post media file is not linked to its secure media record. post-media remains public.", post_id: post.id }, 409);
      }
      const { data: currentPostMediaBucket, error: currentBucketError } = await admin.storage.getBucket("post-media");
      if (currentBucketError || !currentPostMediaBucket) throw new Error("Could not verify the current post-media bucket settings.");
      const { error: privateBucketError } = await admin.storage.updateBucket("post-media", {
        public: false,
        fileSizeLimit: currentPostMediaBucket.fileSizeLimit,
        allowedMimeTypes: currentPostMediaBucket.allowedMimeTypes,
      });
      if (privateBucketError) throw privateBucketError;
      await admin.from("admin_audit_logs").insert({
        actor_id: authData.user.id, entity_type: "storage_bucket", entity_id: "post-media",
        action: "post_media_bucket_made_private",
        details: { migrated_avatars: migratedAvatars, verified_post_media: (legacyPosts || []).length }
      });
      return json({ success: true, bucket: "post-media", public: false, migrated_avatars: migratedAvatars, verified_post_media: (legacyPosts || []).length, message: "Legacy avatars migrated and post-media is now private." });
    }
    if (action === "status") {
      const configured = !!(Deno.env.get("GOOGLE_CLIENT_ID") && Deno.env.get("GOOGLE_CLIENT_SECRET") && Deno.env.get("STORAGE_TOKEN_ENCRYPTION_KEY"));
      const { data, error } = await admin.from("storage_drive_accounts")
        .select("id,drive_email,display_name,storage_limit_bytes,storage_usage_bytes,enabled,status,priority,last_checked_at,last_error,created_at")
        .order("priority", { ascending: true }).order("created_at", { ascending: true });
      if (error) throw error;
      const [driveFiles, legacyFiles, unlinkedDriveFiles, unlinkedLegacyFiles, activeUploads] = await Promise.all([
        admin.from("storage_file_objects").select("id", { count: "exact", head: true }).eq("provider", "google_drive").eq("upload_status", "complete"),
        admin.from("storage_file_objects").select("id", { count: "exact", head: true }).eq("provider", "supabase").eq("upload_status", "complete"),
        admin.from("storage_file_objects").select("id", { count: "exact", head: true }).eq("provider", "google_drive").eq("upload_status", "complete").is("related_entity_id", null),
        admin.from("storage_file_objects").select("id", { count: "exact", head: true }).eq("provider", "supabase").eq("upload_status", "complete").is("related_entity_id", null),
        admin.from("storage_drive_upload_sessions").select("id", { count: "exact", head: true }).is("completed_file_object_id", null).gt("expires_at", new Date().toISOString()),
      ]);
      const statsErrors = [driveFiles.error, legacyFiles.error, unlinkedDriveFiles.error, unlinkedLegacyFiles.error, activeUploads.error].filter(Boolean);
      if (statsErrors.length) throw statsErrors[0];
      const { data: postMediaBucket, error: postMediaBucketError } = await admin.storage.getBucket("post-media");
      if (postMediaBucketError) throw postMediaBucketError;
      const { count: legacyAvatarCount, error: legacyAvatarError } = await admin.from("profiles").select("id", { count: "exact", head: true }).like("avatar_url", "%/storage/v1/object/public/post-media/%");
      if (legacyAvatarError) throw legacyAvatarError;
      const stats = { drive_objects: driveFiles.count || 0, legacy_supabase_objects: legacyFiles.count || 0, unlinked_drive_objects: unlinkedDriveFiles.count || 0, unlinked_legacy_objects: unlinkedLegacyFiles.count || 0, active_upload_sessions: activeUploads.count || 0, post_media_public: postMediaBucket.public, legacy_avatar_profiles: legacyAvatarCount || 0 };
      return json({ success: true, configured, redirectUri: redirectUri(), accounts: data || [], stats });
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