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
  const authorization = req.headers.get("Authorization") || "";
  if (!url || !anon || !service) return reply({ success: false, error: "সার্ভার কনফিগারেশন সম্পূর্ণ নয়।" }, 503);
  if (!authorization.startsWith("Bearer ")) return reply({ success: false, error: "লগইন সেশন প্রয়োজন।" }, 401);

  const caller = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await caller.auth.getUser();
  if (authError || !authData.user) return reply({ success: false, error: "লগইন সেশন যাচাই করা যায়নি।" }, 401);
  const actorId = authData.user.id;

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ success: false, error: "অনুরোধের তথ্য সঠিক নয়।" }, 400); }
  const action = String(body.action || "");

  try {
    const { data: feature, error: featureError } = await admin.from("platform_features")
      .select("enabled,status,rollout_percent").eq("feature_key", "reels_platform").maybeSingle();
    if (featureError) throw featureError;
    if (!feature || !feature.enabled || feature.status !== "active") {
      return reply({ success: false, code: "FEATURE_DISABLED", error: "Reels ফিচারটি এখনো Admin থেকে চালু করা হয়নি।" }, 403);
    }
    const bucket = Number.parseInt(actorId.replaceAll("-", "").slice(0, 8), 16) % 100;
    if (bucket >= Number(feature.rollout_percent || 0)) {
      return reply({ success: false, code: "NOT_IN_ROLLOUT", error: "Reels এখনো আপনার অ্যাকাউন্টে চালু হয়নি।" }, 403);
    }

    const { data: adminFlag } = await caller.rpc("is_ad_center_admin");
    const isAdmin = adminFlag === true;
    const { data: creatorApp } = await admin.from("creator_monetization_applications")
      .select("id").eq("user_id", actorId).eq("status", "approved").limit(1).maybeSingle();
    const role = creatorApp ? "creator" : "member";
    const { data: permission, error: permissionError } = await admin.from("platform_feature_permissions")
      .select("can_view,can_use").eq("feature_key", "reels_platform").eq("role_key", role).maybeSingle();
    if (permissionError) throw permissionError;
    if (!isAdmin && (!permission || (["publish","add_comment"].includes(action) ? !permission.can_use : !permission.can_view))) {
      return reply({ success: false, error: "আপনার Reels ব্যবহারের অনুমতি নেই।" }, 403);
    }

    if (action === "list") {
      const { data, error } = await caller.from("posts")
        .select("id,user_id,content,media_url,media_type,visibility,created_at,reel_duration_seconds,reel_cover_url,reel_audio_title,reel_media_path,profiles!posts_user_id_fkey(id,display_name,username,avatar_url),reel_stats(view_count),likes(user_id),comments(id)")
        .eq("is_reel", true).eq("moderation_hold", false)
        .is("archived_at", null).is("trashed_at", null).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      const { data: followedRows, error: followedError } = await caller.from("follows").select("following_id").eq("follower_id", actorId);
      if (followedError) console.warn("Could not load followed creators for Reel ranking:", followedError.message);
      const followedCreators = new Set((followedRows || []).map((row: Record<string, any>) => String(row.following_id)));
      const candidates = (data || []).map((reel: Record<string, any>) => {
        const stats = Array.isArray(reel.reel_stats) ? reel.reel_stats[0] : reel.reel_stats;
        const views = Math.max(0, Number(stats?.view_count || 0));
        const likes = Array.isArray(reel.likes) ? reel.likes.length : 0;
        const comments = Array.isArray(reel.comments) ? reel.comments.length : 0;
        const ageHours = Math.max(0, (Date.now() - Date.parse(String(reel.created_at))) / 3600000);
        const freshness = 18 * Math.exp(-ageHours / 36);
        const engagementRate = (likes * 2 + comments * 4) / (views + 5);
        const followBoost = followedCreators.has(String(reel.user_id)) ? 12 : 0;
        const score = freshness + Math.log1p(views) * 1.5 + Math.min(25, engagementRate * 10) + followBoost;
        return { ...reel, _recommendationScore: score };
      }).sort((a: Record<string, any>, b: Record<string, any>) => Number(b._recommendationScore) - Number(a._recommendationScore));
      const rankedData: Record<string, any>[] = [];
      const remaining = [...candidates];
      while (remaining.length) {
        const lastCreator = rankedData.length ? rankedData[rankedData.length - 1].user_id : null;
        let nextIndex = remaining.findIndex((item: Record<string, any>) => item.user_id !== lastCreator);
        if (nextIndex < 0) nextIndex = 0;
        const next = remaining.splice(nextIndex, 1)[0];
        const { _recommendationScore, ...cleanReel } = next;
        rankedData.push(cleanReel);
      }
      const reels = await Promise.all(rankedData.map(async (reel: Record<string, any>) => {
        if (!reel.reel_media_path || String(reel.reel_media_path).includes("/drive/")) return reel; // Drive media URLs are resolved with viewer-bound tickets in the client.
        const { data: legacyObject, error: objectError } = await admin.from("storage_file_objects")
          .select("id").eq("related_entity_type", "reel").eq("related_entity_id", reel.id)
          .eq("provider", "supabase").eq("upload_status", "complete").maybeSingle();
        if (objectError || !legacyObject?.id) {
          console.error("legacy reel metadata missing", objectError);
          return { ...reel, media_url: null };
        }
        const ticketResponse = await fetch(url + "/functions/v1/drive-storage", {
          method: "POST",
          headers: { apikey: anon, Authorization: authorization, "Content-Type": "application/json" },
          body: JSON.stringify({ action: "media_ticket", file_object_id: legacyObject.id }),
        });
        const ticket = await ticketResponse.json().catch(() => ({}));
        if (!ticketResponse.ok || !ticket?.success || !ticket?.mediaUrl) {
          console.error("legacy reel media ticket failed", ticket?.error || ticketResponse.status);
          return { ...reel, media_url: null };
        }
        return { ...reel, media_url: ticket.mediaUrl };
      }));
      return reply({ success: true, reels });
    }

    if (action === "publish") {
      const driveFileObjectId = String(body.drive_file_object_id || "");
      const caption = String(body.caption || "").trim().slice(0, 3000);
      const duration = Number(body.duration_seconds);
      const visibility = String(body.visibility || "public");
      const audioTitle = String(body.audio_title || "").trim().slice(0, 120) || null;
      if (!/^[0-9a-f-]{36}$/i.test(driveFileObjectId)) return reply({ success: false, error: "Google Drive media reference is invalid." }, 400);
      if (!Number.isInteger(duration) || duration < 1 || duration > 180) return reply({ success: false, error: "Reels ভিডিও ১ থেকে ১৮০ সেকেন্ডের মধ্যে হতে হবে।" }, 400);
      if (!["public", "followers", "private"].includes(visibility)) return reply({ success: false, error: "Reel visibility value is invalid." }, 400);
      const { data: driveObject, error: driveObjectError } = await admin.from("storage_file_objects")
        .select("id,owner_user_id,provider,external_file_id,mime_type,size_bytes,visibility,upload_status")
        .eq("id", driveFileObjectId).maybeSingle();
      if (driveObjectError) throw driveObjectError;
      if (!driveObject || driveObject.owner_user_id !== actorId || driveObject.provider !== "google_drive" ||
          driveObject.visibility !== visibility || driveObject.upload_status !== "complete" ||
          !String(driveObject.mime_type || "").startsWith("video/") || Number(driveObject.size_bytes || 0) > 1024 * 1024 * 1024) {
        return reply({ success: false, error: "আপনার Google Drive ভিডিও যাচাই করা যায়নি।" }, 400);
      }
      const mediaUrl = "drive-file:" + driveFileObjectId;
      const { data: post, error } = await caller.from("posts").insert({
        user_id: actorId, content: caption, media_url: mediaUrl, reel_media_path: actorId + "/drive/" + driveFileObjectId, media_type: "video",
        visibility, is_reel: true, reel_duration_seconds: duration, reel_audio_title: audioTitle,
      }).select("id,user_id,content,media_url,reel_media_path,media_type,visibility,created_at,reel_duration_seconds,reel_audio_title").single();
      if (error) throw error;
      const { error: linkError } = await admin.from("storage_file_objects").update({
        related_entity_type: "reel", related_entity_id: post.id, content_kind: "video",
      }).eq("id", driveFileObjectId).eq("owner_user_id", actorId);
      if (linkError) throw linkError;
      return reply({ success: true, reel: post, message: "আপনার Reel Google Drive-এ সংরক্ষণ করে প্রকাশিত হয়েছে।" }, 201);
    }

    if (action === "list_comments" || action === "add_comment") {
      const postId = String(body.post_id || "");
      if (!/^[0-9a-f-]{36}$/i.test(postId)) return reply({ success: false, error: "Reel ID সঠিক নয়।" }, 400);
      const { data: visibleReel, error: reelError } = await caller.from("posts")
        .select("id").eq("id", postId).eq("is_reel", true).eq("moderation_hold", false).is("archived_at", null).is("trashed_at", null).maybeSingle();
      if (reelError) throw reelError;
      if (!visibleReel) return reply({ success: false, error: "এই Reel দেখা যাচ্ছে না।" }, 404);
      if (action === "list_comments") {
        const { data, error } = await caller.from("comments")
          .select("id,body,created_at,user_id,profiles!comments_user_id_fkey(display_name,username,avatar_url)")
          .eq("post_id", postId).is("trashed_at", null).order("created_at", { ascending: true }).limit(100);
        if (error) throw error;
        return reply({ success: true, comments: data || [] });
      }
      const content = String(body.body || "").trim().slice(0, 1000);
      if (!content) return reply({ success: false, error: "কমেন্ট লিখুন।" }, 400);
      const { data, error } = await caller.from("comments")
        .insert({ post_id: postId, user_id: actorId, body: content })
        .select("id,body,created_at,user_id").single();
      if (error) throw error;
      return reply({ success: true, comment: data }, 201);
    }

    if (action === "record_view") {
      const postId = String(body.post_id || "");
      const watched = Math.max(0, Math.min(180000, Math.floor(Number(body.watched_ms) || 0)));
      if (!/^[0-9a-f-]{36}$/i.test(postId)) return reply({ success: false, error: "Reel ID সঠিক নয়।" }, 400);
      const { data: priorView, error: priorError } = await caller.from("reel_views")
        .select("id").eq("post_id", postId).eq("viewer_id", actorId).maybeSingle();
      if (priorError) throw priorError;
      const { data, error } = await caller.from("reel_views").upsert({
        post_id: postId, viewer_id: actorId, watched_ms: watched, completed: body.completed === true,
      }, { onConflict: "post_id,viewer_id" }).select("post_id,watched_ms,completed").single();
      if (error) throw error;
      return reply({ success: true, view: data, counted: !priorView });
    }

    return reply({ success: false, error: "Action সমর্থিত নয়।" }, 400);
  } catch (error) {
    console.error("reels-api error", error);
    return reply({ success: false, error: "Reels অনুরোধ সম্পন্ন করা যায়নি।" }, 500);
  }
});
