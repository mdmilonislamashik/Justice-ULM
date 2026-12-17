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

  const caller = createClient(url, anon, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const admin = createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: authData, error: authError } = await caller.auth.getUser();
  if (authError || !authData.user) return reply({ success: false, error: "The login session could not be verified." }, 401);
  const actorId = authData.user.id;
  const { data: allowed, error: roleError } = await caller.rpc("is_ad_center_admin");
  if (roleError || allowed !== true) return reply({ success: false, error: "Admin permission is required for this action." }, 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ success: false, error: "Invalid request payload." }, 400); }
  const action = String(body.action || "");

  try {
    if (action === "list") {
      const [features, permissions, audit] = await Promise.all([
        admin.from("platform_features").select("*").order("category").order("title"),
        admin.from("platform_feature_permissions").select("*").order("feature_key").order("role_key"),
        admin.from("platform_feature_audit_logs").select("id,actor_id,feature_key,action,before_data,after_data,created_at").order("created_at", { ascending: false }).limit(100),
      ]);
      for (const result of [features, permissions, audit]) if (result.error) throw result.error;
      return reply({ success: true, features: features.data || [], permissions: permissions.data || [], audit: audit.data || [] });
    }

    if (action === "update_feature") {
      const key = String(body.feature_key || "");
      const patch = (body.patch && typeof body.patch === "object" ? body.patch : {}) as Record<string, unknown>;
      if (!/^[a-z][a-z0-9_]{2,80}$/.test(key)) return reply({ success: false, error: "Invalid Feature key." }, 400);
      const allowedFields = ["enabled", "status", "rollout_percent", "settings"];
      if (Object.keys(patch).length === 0 || Object.keys(patch).some((field) => !allowedFields.includes(field))) {
        return reply({ success: false, error: "Invalid update payload." }, 400);
      }
      if (patch.status !== undefined && !["planned", "partial", "active", "disabled", "blocked"].includes(String(patch.status))) {
        return reply({ success: false, error: "Invalid Feature status." }, 400);
      }
      if (patch.rollout_percent !== undefined && (!Number.isInteger(patch.rollout_percent) || Number(patch.rollout_percent) < 0 || Number(patch.rollout_percent) > 100)) {
        return reply({ success: false, error: "Rollout must be between 0 and 100 percent." }, 400);
      }
      if (patch.settings !== undefined && (!patch.settings || typeof patch.settings !== "object" || Array.isArray(patch.settings))) {
        return reply({ success: false, error: "Settings must be a JSON object." }, 400);
      }

      const { data: before, error: readError } = await admin.from("platform_features").select("*").eq("feature_key", key).maybeSingle();
      if (readError) throw readError;
      if (!before) return reply({ success: false, error: "Feature not found." }, 404);

      const mergedSettings = patch.settings ? { ...(before.settings || {}), ...(patch.settings as Record<string, unknown>) } : before.settings;
      const enabling = patch.enabled === true;
      if (enabling && before.requires_external_integration && mergedSettings?.integration_verified !== true) {
        return reply({ success: false, error: "The external integration for this feature has not been verified. It cannot be enabled until verification is complete." }, 409);
      }
      if (enabling && patch.status !== "active" && before.status !== "active") {
        return reply({ success: false, error: "Set the Feature status to Active before enabling it." }, 409);
      }
      if (patch.status === "active" && before.requires_external_integration && mergedSettings?.integration_verified !== true) {
        return reply({ success: false, error: "The status cannot be set to Active until the external integration is verified." }, 409);
      }
      const update: Record<string, unknown> = { ...patch, updated_by: actorId };
      if (patch.settings) update.settings = mergedSettings;
      const { data: after, error: updateError } = await admin.from("platform_features").update(update).eq("feature_key", key).select("*").single();
      if (updateError) throw updateError;
      const { error: auditError } = await admin.from("platform_feature_audit_logs").insert({
        actor_id: actorId, feature_key: key, action: "feature_updated", before_data: before, after_data: after,
      });
      if (auditError) console.error("feature audit write failed", auditError.message);
      return reply({ success: true, feature: after, message: "Feature configuration saved." });
    }

    if (action === "update_permission") {
      const key = String(body.feature_key || "");
      const role = String(body.role_key || "");
      const patch = (body.patch && typeof body.patch === "object" ? body.patch : {}) as Record<string, unknown>;
      const allowedFields = ["can_view", "can_use", "can_manage_own", "can_moderate"];
      if (!/^[a-z][a-z0-9_]{2,80}$/.test(key) || !["member", "creator", "guest"].includes(role) ||
          Object.keys(patch).length === 0 || Object.keys(patch).some((field) => !allowedFields.includes(field)) ||
          Object.values(patch).some((value) => typeof value !== "boolean")) {
        return reply({ success: false, error: "Invalid Permission update payload." }, 400);
      }
      const { data: feature, error: featureError } = await admin.from("platform_features").select("feature_key").eq("feature_key", key).maybeSingle();
      if (featureError) throw featureError;
      if (!feature) return reply({ success: false, error: "Feature not found." }, 404);
      const { data: before } = await admin.from("platform_feature_permissions").select("*").eq("feature_key", key).eq("role_key", role).maybeSingle();
      const next = { ...(before || {}), ...patch };
      if (patch.can_view === false) next.can_moderate = false;
      if (patch.can_use === false) next.can_manage_own = false;
      if (next.can_manage_own && !next.can_use) return reply({ success: false, error: "Usage permission is required to allow users to manage their own content." }, 400);
      if (next.can_moderate && !next.can_view) return reply({ success: false, error: "View permission is required to allow moderation." }, 400);
      const { data: after, error: upsertError } = await admin.from("platform_feature_permissions").upsert({
        feature_key: key, role_key: role, ...next, updated_by: actorId, updated_at: new Date().toISOString(),
      }, { onConflict: "feature_key,role_key" }).select("*").single();
      if (upsertError) throw upsertError;
      const { error: auditError } = await admin.from("platform_feature_audit_logs").insert({
        actor_id: actorId, feature_key: key, action: "permission_updated", before_data: before || null, after_data: after,
      });
      if (auditError) console.error("permission audit write failed", auditError.message);
      return reply({ success: true, permission: after, message: "User Permission saved." });
    }

    return reply({ success: false, error: "Unsupported action." }, 400);
  } catch (error) {
    console.error("feature-admin-control error", error);
    return reply({ success: false, error: "The Feature Control request could not be completed." }, 500);
  }
});
