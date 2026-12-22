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
const validUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ ok: false, message: "অনুমোদিত পদ্ধতি নয়।" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const authorization = req.headers.get("Authorization") || "";
  if (!url || !anon || !service) return reply({ ok: false, message: "সার্ভার কনফিগারেশন সম্পূর্ণ নয়।" }, 503);
  if (!authorization.startsWith("Bearer ")) return reply({ ok: false, message: "সাপোর্ট ব্যবহার করতে লগইন করুন।" }, 401);

  const caller = createClient(url, anon, { global: { headers: { Authorization: authorization } }, auth: { persistSession: false, autoRefreshToken: false } });
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await caller.auth.getUser();
  if (authError || !authData.user) return reply({ ok: false, message: "লগইন সেশন যাচাই করা যায়নি।" }, 401);
  const actorId = authData.user.id;
  const { data: adminAllowed } = await caller.rpc("is_ad_center_admin");
  const isAdmin = adminAllowed === true;

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply({ ok: false, message: "অনুরোধের তথ্য সঠিক নয়।" }, 400); }
  const action = String(body.action || "");
  const text = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max);
  const audit = async (actionName: string, entityId: string | null, targetUserId: string | null, details: Record<string, unknown> = {}) => {
    const { error } = await admin.from("admin_audit_logs").insert({
      actor_id: actorId, target_user_id: targetUserId, entity_type: "support", entity_id: entityId,
      action: actionName, details,
    });
    if (error) console.error("support audit log failed", error.message);
  };

  try {
    if (action === "content-report") {
      const postId = text(body.postId, 64);
      const reason = text(body.reason, 40);
      const details = text(body.details, 3000);
      if (!validUuid(postId) || !["spam","harassment","hate","violence","nudity","copyright","misinformation","other"].includes(reason)) {
        return reply({ ok: false, message: "পোস্ট বা রিপোর্টের কারণ সঠিক নয়।" }, 400);
      }
      const { data: post, error: postError } = await caller.from("posts").select("id,user_id,trashed_at").eq("id", postId).maybeSingle();
      if (postError) throw postError;
      if (!post || post.trashed_at) return reply({ ok: false, message: "পোস্টটি পাওয়া যায়নি বা আর রিপোর্ট করা যাবে না।" }, 404);
      if (post.user_id === actorId) return reply({ ok: false, message: "নিজের পোস্ট রিপোর্ট করা যাবে না।" }, 400);
      const { count, error: countError } = await admin.from("content_reports").select("id",{count:"exact",head:true})
        .eq("reporter_id",actorId).gte("created_at",new Date(Date.now()-86400000).toISOString());
      if (countError) throw countError;
      if ((count||0)>=20) return reply({ ok:false,message:"২৪ ঘণ্টায় সর্বোচ্চ ২০টি রিপোর্ট জমা দেওয়া যাবে।" },429);
      const { data: report, error } = await admin.from("content_reports").insert({
        post_id: postId, reporter_id: actorId, reported_user_id: post.user_id, reason, details: details || null,
      }).select("id,status,created_at").single();
      if (error?.code === "23505") return reply({ ok:false,message:"এই পোস্টটি আপনি আগেই রিপোর্ট করেছেন।" },409);
      if (error) throw error;
      return reply({ ok:true,report,message:"রিপোর্ট জমা হয়েছে। Admin পর্যালোচনা করবেন।" });
    }

    if (action === "user-report") {
      const targetUserId = text(body.userId, 64);
      const reason = text(body.reason, 40);
      const details = text(body.details, 3000);
      if (!validUuid(targetUserId) || targetUserId === actorId || !["spam","harassment","hate","violence","nudity","copyright","misinformation","other"].includes(reason)) {
        return reply({ ok: false, message: "ব্যবহারকারী বা রিপোর্টের কারণ সঠিক নয়।" }, 400);
      }
      const { data: target, error: targetError } = await admin.from("profiles").select("id,is_active,admin_deleted_at").eq("id", targetUserId).maybeSingle();
      if (targetError) throw targetError;
      if (!target || target.is_active === false || target.admin_deleted_at) return reply({ ok: false, message: "এই অ্যাকাউন্টটি পাওয়া যায়নি বা রিপোর্ট করা যাবে না।" }, 404);
      const { count, error: countError } = await admin.from("content_reports").select("id", { count: "exact", head: true })
        .eq("reporter_id", actorId).gte("created_at", new Date(Date.now() - 86400000).toISOString());
      if (countError) throw countError;
      if ((count || 0) >= 20) return reply({ ok: false, message: "২৪ ঘণ্টায় সর্বোচ্চ ২০টি রিপোর্ট জমা দেওয়া যাবে।" }, 429);
      const { data: existing, error: existingError } = await admin.from("content_reports").select("id")
        .is("post_id", null).eq("reporter_id", actorId).eq("reported_user_id", targetUserId).maybeSingle();
      if (existingError) throw existingError;
      if (existing) return reply({ ok: false, message: "এই ব্যবহারকারীকে আপনি আগেই রিপোর্ট করেছেন।" }, 409);
      const { data: report, error } = await admin.from("content_reports").insert({
        post_id: null, reporter_id: actorId, reported_user_id: targetUserId, reason, details: details || null,
      }).select("id,status,created_at").single();
      if (error) throw error;
      await audit("user_report_submitted", report.id, targetUserId, { reason });
      return reply({ ok: true, report, message: "ব্যবহারকারীর বিরুদ্ধে রিপোর্ট জমা হয়েছে। Admin পর্যালোচনা করবেন।" });
    }

    if (action === "ticket-create") {
      const category = text(body.category, 30);
      const subject = text(body.subject, 160);
      const description = text(body.description, 5000);
      const priority = ["low", "normal", "high", "urgent"].includes(String(body.priority)) ? String(body.priority) : "normal";
      if (!["account","security","content","copyright","payments","technical","other"].includes(category)) return reply({ ok: false, message: "বিভাগ নির্বাচন সঠিক নয়।" }, 400);
      if (subject.length < 5 || description.length < 10) return reply({ ok: false, message: "বিষয় কমপক্ষে ৫ এবং বিস্তারিত কমপক্ষে ১০ অক্ষর লিখুন।" }, 400);
      const { count, error: countError } = await admin.from("support_tickets").select("id", { count: "exact", head: true })
        .eq("user_id", actorId).gte("created_at", new Date(Date.now() - 86400000).toISOString()).not("status", "in", '("closed","resolved")');
      if (countError) throw countError;
      if ((count || 0) >= 10) return reply({ ok: false, message: "২৪ ঘণ্টায় সর্বোচ্চ ১০টি নতুন টিকিট জমা দেওয়া যাবে।" }, 429);
      const { data: ticket, error } = await admin.from("support_tickets").insert({ user_id: actorId, category, subject, description, priority })
        .select("id,ticket_number,category,subject,description,priority,status,created_at,updated_at").single();
      if (error) throw error;
      await admin.from("support_ticket_messages").insert({ ticket_id: ticket.id, sender_id: actorId, sender_role: "user", message: description });
      return reply({ ok: true, ticket, message: "আপনার সাপোর্ট টিকিট জমা হয়েছে।" });
    }

    if (action === "ticket-list") {
      const { data: tickets, error } = await admin.from("support_tickets")
        .select("id,ticket_number,category,subject,description,priority,status,created_at,updated_at,closed_at")
        .eq("user_id", actorId).order("updated_at", { ascending: false }).limit(50);
      if (error) throw error;
      return reply({ ok: true, tickets: tickets || [] });
    }

    if (action === "ticket-thread") {
      const ticketId = text(body.ticketId, 64);
      if (!validUuid(ticketId)) return reply({ ok: false, message: "টিকিট নম্বর সঠিক নয়।" }, 400);
      let query = admin.from("support_tickets").select("id,ticket_number,user_id,category,subject,description,priority,status,created_at,updated_at").eq("id", ticketId);
      if (!isAdmin) query = query.eq("user_id", actorId);
      const { data: ticket, error } = await query.maybeSingle();
      if (error) throw error;
      if (!ticket) return reply({ ok: false, message: "টিকিট পাওয়া যায়নি বা দেখার অনুমতি নেই।" }, 404);
      const { data: messages, error: messageError } = await admin.from("support_ticket_messages")
        .select("id,sender_id,sender_role,message,created_at").eq("ticket_id", ticketId).order("created_at");
      if (messageError) throw messageError;
      return reply({ ok: true, ticket, messages: messages || [] });
    }

    if (action === "ticket-reply") {
      const ticketId = text(body.ticketId, 64);
      const message = text(body.message, 5000);
      if (!validUuid(ticketId) || message.length < 1) return reply({ ok: false, message: "টিকিট ও উত্তর সঠিকভাবে দিন।" }, 400);
      const { data: ticket, error: ticketError } = await admin.from("support_tickets").select("id,user_id,status").eq("id", ticketId).maybeSingle();
      if (ticketError) throw ticketError;
      if (!ticket || (!isAdmin && ticket.user_id !== actorId)) return reply({ ok: false, message: "টিকিট পাওয়া যায়নি বা অনুমতি নেই।" }, 404);
      if (["closed","resolved"].includes(ticket.status) && !isAdmin) return reply({ ok: false, message: "এই টিকিট বন্ধ। নতুন টিকিট খুলুন।" }, 409);
      const { error } = await admin.from("support_ticket_messages").insert({ ticket_id: ticketId, sender_id: actorId, sender_role: isAdmin ? "admin" : "user", message });
      if (error) throw error;
      const newStatus = isAdmin ? "waiting_user" : "open";
      await admin.from("support_tickets").update({ status: newStatus, updated_at: new Date().toISOString(), ...(isAdmin ? { assigned_admin: actorId } : {}) }).eq("id", ticketId);
      if (isAdmin) await audit("ticket_reply", ticketId, ticket.user_id);
      return reply({ ok: true, message: "উত্তর পাঠানো হয়েছে।" });
    }

    if (action === "ticket-admin-list") {
      if (!isAdmin) return reply({ ok: false, message: "Admin অনুমতি প্রয়োজন।" }, 403);
      const [ticketsRes, profilesRes] = await Promise.all([
        admin.from("support_tickets").select("id,ticket_number,user_id,category,subject,description,priority,status,created_at,updated_at,assigned_admin").order("updated_at", { ascending: false }).limit(200),
        admin.from("profiles").select("id,display_name,username,avatar_url"),
      ]);
      if (ticketsRes.error) throw ticketsRes.error;
      if (profilesRes.error) throw profilesRes.error;
      const profileMap = new Map((profilesRes.data || []).map((p: any) => [p.id, p]));
      return reply({ ok: true, tickets: (ticketsRes.data || []).map((t: any) => ({ ...t, profile: profileMap.get(t.user_id) || null })) });
    }

    if (action === "ticket-admin-status") {
      if (!isAdmin) return reply({ ok: false, message: "Admin অনুমতি প্রয়োজন।" }, 403);
      const ticketId = text(body.ticketId, 64);
      const status = text(body.status, 30);
      if (!validUuid(ticketId) || !["open","in_progress","waiting_user","resolved","closed"].includes(status)) return reply({ ok: false, message: "টিকিটের অবস্থা সঠিক নয়।" }, 400);
      const { data: ticket, error: readError } = await admin.from("support_tickets").select("user_id").eq("id", ticketId).maybeSingle();
      if (readError) throw readError;
      if (!ticket) return reply({ ok: false, message: "টিকিট পাওয়া যায়নি।" }, 404);
      const { error } = await admin.from("support_tickets").update({ status, updated_at: new Date().toISOString(), closed_at: ["resolved","closed"].includes(status) ? new Date().toISOString() : null, assigned_admin: actorId }).eq("id", ticketId);
      if (error) throw error;
      await audit("ticket_status_" + status, ticketId, ticket.user_id);
      return reply({ ok: true, message: "টিকিটের অবস্থা আপডেট হয়েছে।" });
    }

    if (action === "appeal-list") {
      if (isAdmin) {
        const { data, error } = await admin.from("content_moderation_appeals").select("id,enforcement_event_id,moderation_case_id,user_id,reason,evidence_url,status,admin_note,created_at,reviewed_at").order("created_at", { ascending: false }).limit(200);
        if (error) throw error;
        const ids = [...new Set((data || []).map((x: any) => x.user_id))];
        const { data: profiles, error: profileError } = await admin.from("profiles").select("id,display_name,username").in("id", ids.length ? ids : ["00000000-0000-4000-8000-000000000000"]);
        if (profileError) throw profileError;
        const map = new Map((profiles || []).map((p: any) => [p.id,p]));
        return reply({ ok: true, appeals: (data || []).map((x: any) => ({ ...x, profile: map.get(x.user_id) || null })) });
      }
      const [appealsRes, eventsRes] = await Promise.all([
        admin.from("content_moderation_appeals").select("id,enforcement_event_id,moderation_case_id,reason,evidence_url,status,admin_note,created_at,reviewed_at").eq("user_id", actorId).order("created_at", { ascending: false }),
        admin.from("content_enforcement_events").select("id,event_type,reason,evidence_url,created_at").eq("user_id", actorId).eq("is_active", true).order("created_at", { ascending: false }),
      ]);
      if (appealsRes.error) throw appealsRes.error;
      if (eventsRes.error) throw eventsRes.error;
      return reply({ ok: true, appeals: appealsRes.data || [], events: eventsRes.data || [] });
    }

    if (action === "appeal-create") {
      const eventId = text(body.eventId, 64);
      const reason = text(body.reason, 5000);
      const evidenceUrl = text(body.evidenceUrl, 2000);
      if (!validUuid(eventId) || reason.length < 10) return reply({ ok: false, message: "আপিলের কারণ কমপক্ষে ১০ অক্ষরে লিখুন।" }, 400);
      if (evidenceUrl && !evidenceUrl.startsWith("https://")) return reply({ ok: false, message: "প্রমাণের URL অবশ্যই HTTPS হতে হবে।" }, 400);
      const { data: event, error: eventError } = await admin.from("content_enforcement_events")
        .select("id,user_id,case_id,is_active").eq("id", eventId).eq("user_id", actorId).maybeSingle();
      if (eventError) throw eventError;
      if (!event || !event.is_active) return reply({ ok: false, message: "সক্রিয় নোটিশ পাওয়া যায়নি।" }, 404);
      const { data: appeal, error } = await admin.from("content_moderation_appeals").insert({
        enforcement_event_id: eventId, moderation_case_id: event.case_id, user_id: actorId, reason, evidence_url: evidenceUrl || null,
      }).select("id,status,created_at").single();
      if (error?.code === "23505") return reply({ ok: false, message: "এই নোটিশের জন্য একটি আপিল ইতিমধ্যে জমা হয়েছে।" }, 409);
      if (error) throw error;
      return reply({ ok: true, appeal, message: "আপিল জমা হয়েছে। Admin পর্যালোচনার পর সিদ্ধান্ত জানানো হবে।" });
    }

    if (action === "copyright-reference-list") {
      if (!isAdmin) return reply({ ok: false, message: "Admin অনুমতি প্রয়োজন।" }, 403);
      const { data, error } = await admin.from("copyright_reference_assets")
        .select("id,title,rights_holder,source_platform,source_url,evidence_url,content_hash,media_type,status,created_at")
        .order("created_at", { ascending: false }).limit(300);
      if (error) throw error;
      return reply({ ok: true, references: data || [] });
    }

    if (action === "copyright-reference-add") {
      if (!isAdmin) return reply({ ok: false, message: "Admin অনুমতি প্রয়োজন।" }, 403);
      const title = text(body.title, 180);
      const rightsHolder = text(body.rightsHolder, 180);
      const platform = text(body.platform, 60);
      const sourceUrl = text(body.sourceUrl, 2000);
      const evidenceUrl = text(body.evidenceUrl, 2000);
      const contentHash = text(body.contentHash, 64).toLowerCase();
      const mediaType = ["video","audio","image","file"].includes(String(body.mediaType)) ? String(body.mediaType) : "video";
      if (title.length < 3 || rightsHolder.length < 2 || platform.length < 2 ||
          !sourceUrl.startsWith("https://") || !evidenceUrl.startsWith("https://") ||
          !/^[0-9a-f]{64}$/.test(contentHash)) {
        return reply({ ok: false, message: "শিরোনাম, অধিকারীর নাম, প্ল্যাটফর্ম, HTTPS সোর্স/প্রমাণ URL এবং ৬৪ অক্ষরের SHA-256 hash দিন।" }, 400);
      }
      const { data, error } = await admin.from("copyright_reference_assets").insert({
        title, rights_holder: rightsHolder, source_platform: platform, source_url: sourceUrl,
        evidence_url: evidenceUrl, content_hash: contentHash, media_type: mediaType, created_by: actorId,
      }).select("id,title,rights_holder,source_platform,content_hash,status,created_at").single();
      if (error?.code === "23505") return reply({ ok: false, message: "এই SHA-256 hash আগে থেকেই Reference Library-তে আছে।" }, 409);
      if (error) throw error;
      await audit("copyright_reference_added", data.id, null, { source_platform: platform, content_hash: contentHash });
      return reply({ ok: true, reference: data, message: "Copyright Reference Library-তে রেফারেন্স যুক্ত হয়েছে। নতুন আপলোডে exact hash match হলে Admin Review-তে যাবে।" });
    }

    if (action === "copyright-reference-revoke") {
      if (!isAdmin) return reply({ ok: false, message: "Admin অনুমতি প্রয়োজন।" }, 403);
      const referenceId = text(body.referenceId, 64);
      if (!validUuid(referenceId)) return reply({ ok: false, message: "Reference ID সঠিক নয়।" }, 400);
      const { data, error } = await admin.from("copyright_reference_assets").update({ status: "revoked" })
        .eq("id", referenceId).select("id,title").maybeSingle();
      if (error) throw error;
      if (!data) return reply({ ok: false, message: "Reference পাওয়া যায়নি।" }, 404);
      await audit("copyright_reference_revoked", referenceId, null);
      return reply({ ok: true, message: "Reference নিষ্ক্রিয় করা হয়েছে।" });
    }

    if (action === "appeal-decide") {
      if (!isAdmin) return reply({ ok: false, message: "Admin অনুমতি প্রয়োজন।" }, 403);
      const appealId = text(body.appealId, 64);
      const decision = text(body.decision, 30);
      const note = text(body.note, 2000);
      if (!validUuid(appealId) || !["overturned","upheld"].includes(decision) || note.length < 10) return reply({ ok: false, message: "আপিলের সিদ্ধান্ত ও কমপক্ষে ১০ অক্ষরের কারণ দিন।" }, 400);
      const { data: appeal, error: readError } = await admin.from("content_moderation_appeals").select("id,user_id,enforcement_event_id,moderation_case_id,status").eq("id", appealId).maybeSingle();
      if (readError) throw readError;
      if (!appeal) return reply({ ok: false, message: "আপিল পাওয়া যায়নি।" }, 404);
      if (appeal.status !== "pending") return reply({ ok: false, message: "এই আপিলের সিদ্ধান্ত ইতিমধ্যে দেওয়া হয়েছে।" }, 409);
      const { error } = await admin.from("content_moderation_appeals").update({ status: decision, admin_note: note, reviewer_id: actorId, reviewed_at: new Date().toISOString() }).eq("id", appealId);
      if (error) throw error;
      if (decision === "overturned") {
        const { error: eventUpdateError } = await admin.from("content_enforcement_events").update({ is_active: false }).eq("id", appeal.enforcement_event_id);
        if (eventUpdateError) throw eventUpdateError;
        if (appeal.moderation_case_id) {
          const { data: moderationCase, error: caseReadError } = await admin.from("content_moderation_cases")
            .select("id,post_id").eq("id", appeal.moderation_case_id).maybeSingle();
          if (caseReadError) throw caseReadError;
          const { error: caseUpdateError } = await admin.from("content_moderation_cases").update({
            status: "cleared", decision: "clear", strike_issued: false, decision_note: note,
            reviewed_at: new Date().toISOString(), reviewer_id: actorId,
          }).eq("id", appeal.moderation_case_id);
          if (caseUpdateError) throw caseUpdateError;
          if (moderationCase?.post_id) {
            const { data: post, error: postReadError } = await admin.from("posts")
              .select("id,moderation_original_visibility").eq("id", moderationCase.post_id).maybeSingle();
            if (postReadError) throw postReadError;
            if (post) {
              const { error: restoreError } = await admin.from("posts").update({
                visibility: post.moderation_original_visibility || "public",
                moderation_hold: false, moderation_original_visibility: null,
                detection_status: "appeal_overturned",
              }).eq("id", post.id);
              if (restoreError) throw restoreError;
            }
          }
        }
      }
      await audit("appeal_" + decision, appealId, appeal.user_id);
      return reply({ ok: true, message: decision === "overturned" ? "আপিল মঞ্জুর হয়েছে; সক্রিয় নোটিশ প্রত্যাহার করা হয়েছে।" : "আপিল পর্যালোচনা করে মূল সিদ্ধান্ত বহাল রাখা হয়েছে।" });
    }

    return reply({ ok: false, message: "অজানা সাপোর্ট অ্যাকশন।" }, 400);
  } catch (error) {
    console.error("help-support error", error);
    return reply({ ok: false, message: "অনুরোধ সম্পন্ন করা যায়নি। পরে আবার চেষ্টা করুন।" }, 500);
  }
});
