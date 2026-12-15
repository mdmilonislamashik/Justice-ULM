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
  const userId = authData.user.id;

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ success: false, error: "অনুরোধের তথ্য সঠিক নয়।" }, 400); }
  const action = String(body.action || "");
  const featureMap: Record<string, string> = {
    list_pages: "pages", create_page: "pages", follow_page: "pages", unfollow_page: "pages",
    update_page: "pages", delete_page: "pages", publish_page_post: "pages", list_page_posts: "pages",
    list_saved_posts: "saved_posts", save_post: "saved_posts", unsave_post: "saved_posts",
    list_birthdays: "birthdays", update_birthday: "birthdays",
    list_events: "events", create_event: "events", update_event: "events", delete_event: "events", rsvp_event: "events",
  };
  const featureKey = featureMap[action];
  if (!featureKey) return reply({ success: false, error: "Action সমর্থিত নয়।" }, 400);

  try {
    const { data: adminFlag } = await caller.rpc("is_ad_center_admin");
    const isAdmin = adminFlag === true;
    const { data: creatorApp } = await admin.from("creator_monetization_applications")
      .select("id").eq("user_id", userId).eq("status", "approved").limit(1).maybeSingle();
    const role = creatorApp ? "creator" : "member";
    const { data: feature, error: featureError } = await admin.from("platform_features")
      .select("enabled,status,rollout_percent").eq("feature_key", featureKey).maybeSingle();
    if (featureError) throw featureError;
    if (!isAdmin && (!feature || !feature.enabled || feature.status !== "active")) {
      return reply({ success: false, code: "FEATURE_DISABLED", error: "এই ফিচারটি এখনো Admin থেকে চালু করা হয়নি।" }, 403);
    }
    const bucket = Number.parseInt(userId.replaceAll("-", "").slice(0, 8), 16) % 100;
    if (!isAdmin && bucket >= Number(feature?.rollout_percent || 0)) {
      return reply({ success: false, code: "NOT_IN_ROLLOUT", error: "এই ফিচারটি এখনো আপনার অ্যাকাউন্টে চালু হয়নি।" }, 403);
    }
    const readActions = new Set(["list_pages","list_saved_posts","list_birthdays","list_events","list_page_posts"]);
    const { data: permission, error: permissionError } = await admin.from("platform_feature_permissions")
      .select("can_view,can_use,can_manage_own").eq("feature_key", featureKey).eq("role_key", role).maybeSingle();
    if (permissionError) throw permissionError;
    const manageActions = new Set(["update_page","delete_page","update_event","delete_event"]);\n    if (!isAdmin && (!permission || (readActions.has(action) ? !permission.can_view : (manageActions.has(action) ? !permission.can_manage_own : !permission.can_use)))) {
      return reply({ success: false, error: "এই ফিচার ব্যবহারের অনুমতি নেই।" }, 403);
    }

    if (action === "list_pages") {
      const { data: pages, error } = await admin.from("pages").select("*")
        .or("visibility.eq.public,owner_user_id.eq." + userId).order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      const ids = (pages || []).map((p: any) => p.id);
      const [{ data: follows }, { data: memberships }, { data: counts }] = await Promise.all([
        ids.length ? admin.from("page_followers").select("page_id").eq("user_id", userId).in("page_id", ids) : Promise.resolve({ data: [] }),
        ids.length ? admin.from("page_members").select("page_id,role").eq("user_id", userId).in("page_id", ids) : Promise.resolve({ data: [] }),
        ids.length ? admin.from("page_followers").select("page_id").in("page_id", ids) : Promise.resolve({ data: [] }),
      ]);
      const following = new Set((follows || []).map((x: any) => x.page_id));
      const memberMap = new Map((memberships || []).map((x: any) => [x.page_id, x.role]));
      const countMap = new Map<string, number>();
      for (const row of counts || []) countMap.set(row.page_id, (countMap.get(row.page_id) || 0) + 1);
      return reply({ success: true, pages: (pages || []).map((p: any) => ({
        ...p, follower_count: countMap.get(p.id) || 0, is_following: following.has(p.id),
        my_role: memberMap.get(p.id) || (p.owner_user_id === userId ? "admin" : null),
      })) });
    }

    if (action === "create_page") {
      const name = String(body.name || "").trim().slice(0, 80);
      const category = String(body.category || "Community").trim().slice(0, 60);
      const description = String(body.description || "").trim().slice(0, 2000);
      const slug = (String(body.slug || name).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) || "page") + "-" + crypto.randomUUID().slice(0, 8);
      if (name.length < 2) return reply({ success: false, error: "Page-এর নাম কমপক্ষে ২ অক্ষর হতে হবে।" }, 400);
      const { data: page, error } = await admin.from("pages").insert({ name, slug, category, description, owner_user_id: userId })
        .select("*").single();
      if (error) throw error;
      const { error: memberError } = await admin.from("page_members").insert({ page_id: page.id, user_id: userId, role: "admin" });
      if (memberError) { await admin.from("pages").delete().eq("id", page.id); throw memberError; }
      return reply({ success: true, page }, 201);
    }

    if (action === "follow_page" || action === "unfollow_page") {
      const pageId = String(body.page_id || "");
      const { data: page, error: pageError } = await admin.from("pages").select("id,visibility").eq("id", pageId).maybeSingle();
      if (pageError) throw pageError;
      if (!page || page.visibility !== "public") return reply({ success: false, error: "Page পাওয়া যায়নি।" }, 404);
      const result = action === "follow_page"
        ? await admin.from("page_followers").upsert({ page_id: pageId, user_id: userId }, { onConflict: "page_id,user_id" })
        : await admin.from("page_followers").delete().eq("page_id", pageId).eq("user_id", userId);
      if (result.error) throw result.error;
      return reply({ success: true });
    }

    if (action === "update_page" || action === "delete_page") {
      const pageId = String(body.page_id || "");
      const { data: membership } = await admin.from("page_members").select("role").eq("page_id", pageId).eq("user_id", userId).maybeSingle();
      const { data: page } = await admin.from("pages").select("owner_user_id").eq("id", pageId).maybeSingle();
      if (!page || (!isAdmin && page.owner_user_id !== userId && membership?.role !== "admin")) return reply({ success: false, error: "Page পরিচালনার অনুমতি নেই।" }, 403);
      if (action === "delete_page") {
        const { error } = await admin.from("pages").delete().eq("id", pageId);
        if (error) throw error;
        return reply({ success: true });
      }
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (body.name !== undefined) patch.name = String(body.name).trim().slice(0, 80);
      if (body.category !== undefined) patch.category = String(body.category).trim().slice(0, 60);
      if (body.description !== undefined) patch.description = String(body.description).trim().slice(0, 2000);
      if (body.visibility !== undefined && ["public","unpublished"].includes(String(body.visibility))) patch.visibility = body.visibility;
      const { data, error } = await admin.from("pages").update(patch).eq("id", pageId).select("*").single();
      if (error) throw error;
      return reply({ success: true, page: data });
    }

    if (action === "publish_page_post") {
      const pageId = String(body.page_id || "");
      const { data: membership } = await admin.from("page_members").select("role").eq("page_id", pageId).eq("user_id", userId).maybeSingle();
      if (!membership || !["admin","editor"].includes(membership.role)) return reply({ success: false, error: "এই Page-এ পোস্ট করার অনুমতি নেই।" }, 403);
      const content = String(body.content || "").trim().slice(0, 5000);
      if (!content) return reply({ success: false, error: "পোস্টের লেখা দিন।" }, 400);
      const { data, error } = await admin.from("posts").insert({ user_id: userId, page_id: pageId, content, visibility: "public" })
        .select("id,content,created_at,user_id,page_id").single();
      if (error) throw error;
      return reply({ success: true, post: data }, 201);
    }

    if (action === "list_page_posts") {
      const pageId = String(body.page_id || "");
      const { data: page } = await admin.from("pages").select("visibility,owner_user_id").eq("id", pageId).maybeSingle();
      if (!page || (page.visibility !== "public" && page.owner_user_id !== userId)) return reply({ success: false, error: "Page পাওয়া যায়নি।" }, 404);
      const { data, error } = await admin.from("posts").select("id,user_id,content,media_url,media_type,created_at,profiles!posts_user_id_fkey(display_name,username,avatar_url)")
        .eq("page_id", pageId).eq("moderation_hold", false).is("archived_at", null).is("trashed_at", null)
        .order("created_at", { ascending: false }).limit(50);
      if (error) throw error;
      return reply({ success: true, posts: data || [] });
    }

    if (action === "list_saved_posts") {
      const { data, error } = await admin.from("saved_posts").select("id,collection_name,created_at,post:posts(id,user_id,content,media_url,media_type,visibility,created_at,moderation_hold,archived_at,trashed_at,profiles!posts_user_id_fkey(display_name,username,avatar_url))")
        .eq("user_id", userId).order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      const visible = (data || []).filter((row: any) => {
        const p = Array.isArray(row.post) ? row.post[0] : row.post;
        return p && !p.moderation_hold && !p.archived_at && !p.trashed_at && (p.user_id === userId || p.visibility === "public");
      });
      return reply({ success: true, saved: visible });
    }

    if (action === "save_post" || action === "unsave_post") {
      const postId = String(body.post_id || "");
      if (action === "save_post") {
        const { data: post, error } = await admin.from("posts").select("id,user_id,visibility,moderation_hold,archived_at,trashed_at").eq("id", postId).maybeSingle();
        if (error) throw error;
        if (!post || post.moderation_hold || post.archived_at || post.trashed_at || (post.user_id !== userId && post.visibility !== "public")) {
          return reply({ success: false, error: "এই পোস্টটি সংরক্ষণ করা যাচ্ছে না।" }, 404);
        }
        const { error: saveError } = await admin.from("saved_posts").upsert({ user_id: userId, post_id: postId }, { onConflict: "user_id,post_id" });
        if (saveError) throw saveError;
      } else {
        const { error } = await admin.from("saved_posts").delete().eq("user_id", userId).eq("post_id", postId);
        if (error) throw error;
      }
      return reply({ success: true });
    }

    if (action === "list_birthdays") {
      const { data: people, error } = await admin.from("profiles").select("id,display_name,username,avatar_url,birthday_date,birthday_visibility,is_active")
        .not("birthday_date", "is", null).eq("is_active", true).limit(1000);
      if (error) throw error;
      const { data: friends, error: friendError } = await admin.from("friend_requests").select("sender_id,recipient_id")
        .eq("status", "accepted").or("sender_id.eq." + userId + ",recipient_id.eq." + userId);
      if (friendError) throw friendError;
      const friendIds = new Set((friends || []).map((f: any) => f.sender_id === userId ? f.recipient_id : f.sender_id));
      const today = new Date();
      const horizon = new Date(today); horizon.setDate(horizon.getDate() + 45);
      const upcoming = (people || []).filter((p: any) => p.id !== userId && (
        p.birthday_visibility === "public" || (p.birthday_visibility === "friends" && friendIds.has(p.id))
      )).map((p: any) => {
        const [year, month, day] = String(p.birthday_date).slice(0,10).split("-").map(Number);
        let next = new Date(Date.UTC(today.getUTCFullYear(), month - 1, day));
        if (next < new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))) next = new Date(Date.UTC(today.getUTCFullYear() + 1, month - 1, day));
        return { id: p.id, display_name: p.display_name, username: p.username, avatar_url: p.avatar_url, month, day, next_date: next.toISOString().slice(0,10) };
      }).filter((p: any) => p.next_date <= horizon.toISOString().slice(0,10))
        .sort((a: any,b: any) => a.next_date.localeCompare(b.next_date));
      const { data: mine } = await admin.from("profiles").select("birthday_date,birthday_visibility").eq("id", userId).maybeSingle();
      return reply({ success: true, birthdays: upcoming, mine });
    }

    if (action === "update_birthday") {
      const date = body.birthday_date ? String(body.birthday_date) : null;
      const visibility = String(body.birthday_visibility || "friends");
      if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || date > new Date().toISOString().slice(0,10))) {
        return reply({ success: false, error: "জন্মতারিখ সঠিক নয়।" }, 400);
      }
      if (!["private","friends","public"].includes(visibility)) return reply({ success: false, error: "Birthday privacy সঠিক নয়।" }, 400);
      const { error } = await admin.from("profiles").update({ birthday_date: date, birthday_visibility: visibility }).eq("id", userId);
      if (error) throw error;
      return reply({ success: true });
    }

    if (action === "list_events") {
      const { data: events, error } = await admin.from("events").select("*")
        .or("visibility.eq.public,organizer_user_id.eq." + userId).gte("starts_at", new Date(Date.now() - 86400000).toISOString())
        .order("starts_at", { ascending: true }).limit(100);
      if (error) throw error;
      const ids = (events || []).map((e: any) => e.id);
      const [{ data: rsvps }, { data: mine }] = await Promise.all([
        ids.length ? admin.from("event_rsvps").select("event_id,response").in("event_id", ids) : Promise.resolve({ data: [] }),
        ids.length ? admin.from("event_rsvps").select("event_id,response").eq("user_id", userId).in("event_id", ids) : Promise.resolve({ data: [] }),
      ]);
      const counts = new Map<string,number>();
      for (const row of rsvps || []) if (row.response === "going") counts.set(row.event_id,(counts.get(row.event_id)||0)+1);
      const myMap = new Map((mine || []).map((row: any) => [row.event_id,row.response]));
      return reply({ success: true, events: (events || []).map((e: any) => ({ ...e, going_count: counts.get(e.id)||0, my_response: myMap.get(e.id)||null })) });
    }

    if (action === "create_event") {
      const title = String(body.title || "").trim().slice(0,120);
      const startsAt = String(body.starts_at || "");
      const endsAt = body.ends_at ? String(body.ends_at) : null;
      if (title.length < 3 || Number.isNaN(Date.parse(startsAt)) || Date.parse(startsAt) <= Date.now() || (endsAt && (Number.isNaN(Date.parse(endsAt)) || Date.parse(endsAt) <= Date.parse(startsAt)))) {
        return reply({ success: false, error: "ইভেন্টের নাম ও সময় সঠিকভাবে দিন।" }, 400);
      }
      const visibility = String(body.visibility || "public");
      if (!["public","private"].includes(visibility)) return reply({ success: false, error: "ইভেন্টের privacy সঠিক নয়।" }, 400);
      const { data, error } = await admin.from("events").insert({
        organizer_user_id: userId, title, description: String(body.description || "").trim().slice(0,5000),
        location: String(body.location || "").trim().slice(0,300), starts_at: startsAt, ends_at: endsAt, visibility,
      }).select("*").single();
      if (error) throw error;
      return reply({ success: true, event: data }, 201);
    }

    if (action === "update_event" || action === "delete_event") {
      const eventId = String(body.event_id || "");
      const { data: event } = await admin.from("events").select("organizer_user_id").eq("id", eventId).maybeSingle();
      if (!event || (!isAdmin && event.organizer_user_id !== userId)) return reply({ success: false, error: "ইভেন্ট পরিচালনার অনুমতি নেই।" }, 403);
      if (action === "delete_event") {
        const { error } = await admin.from("events").delete().eq("id", eventId);
        if (error) throw error;
        return reply({ success: true });
      }
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      for (const key of ["title","description","location","starts_at","ends_at","visibility"]) {
        if (body[key] !== undefined) patch[key] = body[key];
      }
      const { data, error } = await admin.from("events").update(patch).eq("id", eventId).select("*").single();
      if (error) throw error;
      return reply({ success: true, event: data });
    }

    if (action === "rsvp_event") {
      const eventId = String(body.event_id || "");
      const response = String(body.response || "going");
      if (!["going","interested","not_going"].includes(response)) return reply({ success: false, error: "RSVP response সঠিক নয়।" }, 400);
      const { data: event } = await admin.from("events").select("id,visibility,organizer_user_id").eq("id", eventId).maybeSingle();
      if (!event || (event.visibility !== "public" && event.organizer_user_id !== userId)) return reply({ success: false, error: "ইভেন্ট পাওয়া যায়নি।" }, 404);
      const { error } = await admin.from("event_rsvps").upsert({ event_id: eventId, user_id: userId, response, updated_at: new Date().toISOString() }, { onConflict: "event_id,user_id" });
      if (error) throw error;
      return reply({ success: true });
    }

    return reply({ success: false, error: "Action সমর্থিত নয়।" }, 400);
  } catch (error) {
    console.error("social-modules-api error", error);
    return reply({ success: false, error: "অনুরোধ সম্পন্ন করা যায়নি।" }, 500);
  }
});
