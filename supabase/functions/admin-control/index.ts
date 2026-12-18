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

const getObjectPath = (bucket: string, value: string | null | undefined) => {
  if (!value) return null;
  try {
    const url = new URL(value);
    const marker = `/storage/v1/object/`;
    const at = url.pathname.indexOf(marker);
    if (at >= 0) {
      const tail = url.pathname.slice(at + marker.length);
      const parts = tail.split("/");
      if (["public", "sign", "authenticated"].includes(parts[0])) parts.shift();
      if (parts[0] === bucket) return decodeURIComponent(parts.slice(1).join("/"));
    }
  } catch {
    if (!value.startsWith("http")) return value.replace(/^\/+/, "");
  }
  return null;
};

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
  try { body = await req.json(); }
  catch { return reply({ success: false, error: "Invalid request payload." }, 400); }

  const action = String(body.action || "");
  const targetId = String(body.userId || body.targetId || "");
  const validUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  const log = async (entityType: string, entityId: string | null, actionName: string, targetUserId: string | null, details: Record<string, unknown> = {}) => {
    const { error } = await admin.from("admin_audit_logs").insert({
      actor_id: actorId, target_user_id: targetUserId, entity_type: entityType,
      entity_id: entityId, action: actionName, details,
    });
    if (error) console.error("audit log write failed", error.message);
  };
  const removeObject = async (bucket: string, path: string | null) => {
    if (!path) return;
    const { error } = await admin.storage.from(bucket).remove([path]);
    if (error) console.error("storage cleanup failed", bucket, error.message);
  };

  try {
    if (action === "list") {
      const [profilesRes, postsRes, commentsRes, kycRes, auditRes, moderationRes, reportsRes] = await Promise.all([
        admin.from("profiles").select("id,username,display_name,avatar_url,is_active,admin_deleted_at,admin_banned_until,admin_ban_reason,created_at").order("created_at", { ascending: false }).limit(500),
        admin.from("posts").select("id,user_id,content,media_url,media_type,content_hash,declared_source,detection_status,file_scan,created_at,trashed_at,profiles!posts_user_id_fkey(display_name,username)").order("created_at", { ascending: false }).limit(100),
        admin.from("comments").select("id,user_id,post_id,body,created_at,trashed_at,profiles!comments_user_id_fkey(display_name,username)").order("created_at", { ascending: false }).limit(100),
        admin.from("kyc_submissions").select("id,user_id,selfie_path,status,review_note,submitted_at,reviewed_at").order("submitted_at", { ascending: false }).limit(200),
        admin.from("admin_audit_logs").select("id,actor_id,target_user_id,entity_type,entity_id,action,details,created_at").order("created_at", { ascending: false }).limit(100),
        admin.from("content_moderation_cases").select("id,post_id,owner_id,content_hash,content_excerpt,media_type,media_url,declared_source,file_scan,match_type,matched_post_id,matched_reference_id,matched_platform,match_confidence,status,decision,decision_note,evidence_url,strike_issued,created_at,reviewed_at").order("created_at", { ascending: false }).limit(250),
        admin.from("content_reports").select("id,post_id,reporter_id,reported_user_id,reason,details,status,admin_note,created_at,reviewed_at").order("created_at", { ascending: false }).limit(250),
      ]);
      for (const result of [profilesRes, postsRes, commentsRes, kycRes, auditRes, moderationRes, reportsRes]) {
        if (result.error) throw result.error;
      }

      const authUsers: Record<string, any> = {};
      for (let page = 1; page <= 5; page++) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
        if (error) throw error;
        for (const item of data.users) authUsers[item.id] = item;
        if (data.users.length < 200) break;
      }
      const kycRows = await Promise.all((kycRes.data || []).map(async (row: any) => {
        const { data } = row.selfie_path
          ? await admin.storage.from("kyc-documents").createSignedUrl(row.selfie_path, 600)
          : { data: null };
        return { ...row, selfie_url: data?.signedUrl || null };
      }));
      const users = (profilesRes.data || []).map((profile: any) => {
        const authUser = authUsers[profile.id];
        return {
          ...profile,
          email: authUser?.email || "",
          last_sign_in_at: authUser?.last_sign_in_at || null,
          confirmed_at: authUser?.email_confirmed_at || null,
        };
      });
      return reply({
        success: true,
        users,
        posts: postsRes.data || [],
        comments: commentsRes.data || [],
        verifications: kycRows,
        audit: auditRes.data || [],
        moderation: moderationRes.data || [],
        reports: reportsRes.data || [],
      });
    }

    if (action === "membership_list") {
      const { data: membershipRows, error: membershipError } = await admin
        .from("premium_memberships")
        .select("id,user_id,tier,starts_at,expires_at,status,granted_by,created_at,note")
        .order("created_at", { ascending: false })
        .limit(500);
      if (membershipError) throw membershipError;
      const memberIds = [...new Set((membershipRows || []).map((row: any) => row.user_id))];
      let profiles: any[] = [];
      if (memberIds.length) {
        const { data, error } = await admin.from("profiles")
          .select("id,display_name,username,avatar_url").in("id", memberIds);
        if (error) throw error;
        profiles = data || [];
      }
      const profileMap = new Map(profiles.map((profile: any) => [profile.id, profile]));
      const memberships = (membershipRows || []).map((row: any) => ({
        ...row, profile: profileMap.get(row.user_id) || null,
        status: row.status === "active" && new Date(row.expires_at).getTime() <= Date.now() ? "expired" : row.status,
      }));
      return reply({ success: true, memberships });
    }

    if (action === "membership_assign") {
      const userId = String(body.userId || "");
      const durationDays = Number(body.durationDays);
      const note = String(body.note || "").trim().slice(0, 1000);
      if (!validUuid(userId)) return reply({ success: false, error: "Select a valid member account." }, 400);
      if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 3650) {
        return reply({ success: false, error: "Membership duration must be between 1 and 3650 days." }, 400);
      }
      const { data, error } = await admin.rpc("admin_grant_premium_membership", {
        p_actor: actorId, p_user_id: userId, p_duration_days: durationDays, p_note: note || null,
      });
      if (error) throw error;
      await log("premium_membership", String(data?.membership_id || userId),
        data?.event_type === "extended" ? "premium_membership_extended" : "premium_membership_granted",
        userId, { duration_days: durationDays, expires_at: data?.expires_at || null, note });
      return reply({ success: true, result: data, message: data?.event_type === "extended"
        ? "Premium Membership extended successfully."
        : "Premium Membership granted successfully." });
    }

    if (action === "membership_revoke") {
      const membershipId = String(body.membershipId || "");
      const note = String(body.note || "").trim().slice(0, 1000);
      if (!validUuid(membershipId)) return reply({ success: false, error: "Invalid membership ID." }, 400);
      const { data: existing, error: readError } = await admin.from("premium_memberships")
        .select("id,user_id").eq("id", membershipId).maybeSingle();
      if (readError) throw readError;
      if (!existing) return reply({ success: false, error: "Membership not found." }, 404);
      const { data, error } = await admin.rpc("admin_revoke_premium_membership", {
        p_actor: actorId, p_membership_id: membershipId, p_note: note || null,
      });
      if (error) throw error;
      await log("premium_membership", membershipId, "premium_membership_revoked",
        existing.user_id, { note });
      return reply({ success: true, result: data, message: "Premium Membership revoked successfully." });
    }

    if (action === "soft_delete_user" || action === "restore_user" || action === "ban_user" || action === "unban_user" || action === "permanent_delete_user") {
      if (!validUuid(targetId)) return reply({ success: false, error: "Invalid user ID." }, 400);
      if (targetId === actorId) return reply({ success: false, error: "You cannot perform this action on your own Admin account." }, 400);
      const { data: targetIsAdmin, error: adminCheckError } = await admin.rpc("admin_control_is_admin", { p_user_id: targetId });
      if (adminCheckError) throw adminCheckError;
      if (targetIsAdmin) return reply({ success: false, error: "Another Admin account cannot be deleted or managed." }, 403);

      if (action === "soft_delete_user") {
        const { error } = await admin.from("profiles").update({ admin_deleted_at: new Date().toISOString() }).eq("id", targetId);
        if (error) throw error;
        await log("user", targetId, action, targetId);
        return reply({ success: true, message: "The account has been moved to Trash and can be restored." });
      }
      if (action === "restore_user") {
        const { error } = await admin.from("profiles").update({ admin_deleted_at: null }).eq("id", targetId);
        if (error) throw error;
        await log("user", targetId, action, targetId);
        return reply({ success: true, message: "The account has been restored." });
      }
      if (action === "ban_user") {
        const hours = Number(body.durationHours);
        if (!Number.isFinite(hours) || hours < 1 || hours > 876000) return reply({ success: false, error: "Ban duration must be between 1 hour and 100 years." }, 400);
        const reason = String(body.reason || "").trim().slice(0, 500);
        const until = new Date(Date.now() + hours * 3600000).toISOString();
        const { error } = await admin.from("profiles").update({ admin_banned_until: until, admin_ban_reason: reason || null }).eq("id", targetId);
        if (error) throw error;
        await log("user", targetId, action, targetId, { duration_hours: hours, reason });
        return reply({ success: true, message: "The user has been banned for the specified duration." });
      }
      if (action === "unban_user") {
        const { error } = await admin.from("profiles").update({ admin_banned_until: null, admin_ban_reason: null }).eq("id", targetId);
        if (error) throw error;
        await log("user", targetId, action, targetId);
        return reply({ success: true, message: "The user's ban has been lifted." });
      }

      const { error: deleteError } = await admin.auth.admin.deleteUser(targetId);
      if (deleteError) throw deleteError;

      // Registration claims are intentionally not FK-cascaded from auth.users.
      // Remove the deleted account's claim so its unique IP/device hashes are released.
      const { error: claimCleanupError } = await admin
        .from("registration_claims")
        .delete()
        .eq("user_id", targetId);
      if (claimCleanupError) {
        console.error("registration claim cleanup failed", claimCleanupError.message);
        return reply({
          success: false,
          error: "The Auth account was deleted, but the IP/device registration lock could not be cleared. Admin assistance is required.",
        }, 500);
      }

      const buckets = ["post-media", "marketplace-images", "kyc-documents", "chat-attachments"];
      for (const bucket of buckets) {
        const paths: string[] = [];
        const walk = async (prefix: string, depth: number) => {
          if (depth > 5) return;
          const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 1000 });
          if (error) { console.error("storage list failed", bucket, error.message); return; }
          for (const item of data || []) {
            const path = prefix ? prefix + "/" + item.name : item.name;
            if (item.id) {
              const parts = path.split("/");
              const owned = bucket === "chat-attachments" ? parts.includes(targetId) : parts[0] === targetId;
              if (owned) paths.push(path);
            } else {
              await walk(path, depth + 1);
            }
          }
        };
        await walk("", 0);
        for (let i = 0; i < paths.length; i += 100) {
          const { error } = await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
          if (error) console.error("storage removal failed", bucket, error.message);
        }
      }
      await log("user", targetId, action, targetId, { account_deleted: true });
      return reply({ success: true, message: "The account and associated data have been permanently deleted." });
    }

    if (action === "report_decision") {
      const reportId = String(body.reportId || "");
      const decision = String(body.decision || "");
      const note = String(body.note || "").trim().slice(0, 2000);
      if (!validUuid(reportId) || !["dismiss","remove","warning"].includes(decision)) {
        return reply({ success:false,error:"Invalid Report ID or decision." },400);
      }
      if (decision !== "dismiss" && note.length < 10) {
        return reply({ success:false,error:"The decision reason must be at least 10 characters." },400);
      }
      const { data: report, error: reportError } = await admin.from("content_reports")
        .select("id,post_id,reporter_id,reported_user_id,status").eq("id",reportId).maybeSingle();
      if (reportError) throw reportError;
      if (!report) return reply({ success:false,error:"Report not found." },404);
      if (report.status !== "pending" && report.status !== "reviewing") {
        return reply({ success:false,error:"This Report has already been resolved." },409);
      }
      const { error: updateError } = await admin.from("content_reports").update({
        status: decision === "dismiss" ? "dismissed" : "action_taken",
        admin_note: note || "No policy violation found.",
        reviewer_id: actorId, reviewed_at: new Date().toISOString(),
      }).eq("id",reportId);
      if (updateError) throw updateError;
      if (decision === "remove" && report.post_id) {
        const { error } = await admin.from("posts").update({trashed_at:new Date().toISOString()}).eq("id",report.post_id);
        if (error) throw error;
      }
      if (decision === "warning" && report.reported_user_id) {
        const { error } = await admin.from("content_enforcement_events").insert({
          post_id: report.post_id, user_id: report.reported_user_id, event_type:"warning", reason:note,
        });
        if (error) throw error;
      }
      await log("content_report",reportId,"report_"+decision,report.reported_user_id,{post_id:report.post_id,reporter_id:report.reporter_id});
      return reply({success:true,message:decision==="dismiss"?"The Report was reviewed and closed.":decision==="remove"?"The reported post has been moved to Trash.":"A warning has been recorded for the user."});
    }

    if (action === "moderation_decision") {
      const caseId = String(body.caseId || "");
      const decision = String(body.decision || "");
      const note = String(body.note || "").trim().slice(0, 2000);
      const evidenceUrl = String(body.evidenceUrl || "").trim().slice(0, 2000);
      if (!validUuid(caseId) || !["clear", "remove", "warning", "copyright_strike"].includes(decision)) {
        return reply({ success: false, error: "Invalid moderation case or decision." }, 400);
      }
      if (["warning", "copyright_strike", "remove"].includes(decision) && note.length < 10) {
        return reply({ success: false, error: "The decision reason must be at least 10 characters." }, 400);
      }
      if (decision === "copyright_strike" && !evidenceUrl.startsWith("https://")) {
        return reply({ success: false, error: "Provide a URL proving ownership or the original source before issuing a copyright strike." }, 400);
      }
      if (decision === "copyright_strike" && (!evidenceUrl.startsWith("https://") || !body.caseId)) {
        return reply({ success: false, error: "Verified HTTPS evidence is required for a copyright strike." }, 400);
      }
      const { data: moderationCase, error: caseError } = await admin.from("content_moderation_cases")
        .select("id,post_id,owner_id,match_type,matched_reference_id,status")
        .eq("id", caseId).maybeSingle();
      if (caseError) throw caseError;
      if (!moderationCase) return reply({ success: false, error: "Moderation case not found." }, 404);
      if (decision === "copyright_strike" && moderationCase.match_type !== "external_reference_match") {
        return reply({ success: false, error: "A Copyright Strike can only be recorded when an external exact-hash match is verified in the Reference Library." }, 409);
      }

      const { error: updateError } = await admin.from("content_moderation_cases").update({
        status: decision === "clear" ? "cleared" : "action_taken",
        decision,
        decision_note: note || null,
        evidence_url: evidenceUrl || null,
        strike_issued: decision === "copyright_strike",
        reviewer_id: actorId,
        reviewed_at: new Date().toISOString(),
      }).eq("id", caseId);
      if (updateError) throw updateError;

      if (decision === "clear" && moderationCase.post_id) {
        const { data: post, error: readPostError } = await admin.from("posts")
          .select("id,moderation_original_visibility").eq("id", moderationCase.post_id).maybeSingle();
        if (readPostError) throw readPostError;
        if (post) {
          const { error } = await admin.from("posts").update({
            visibility: post.moderation_original_visibility || "public",
            moderation_hold: false,
            moderation_original_visibility: null,
            detection_status: "review_cleared",
          }).eq("id", moderationCase.post_id);
          if (error) throw error;
        }
      }
      if (decision === "remove" && moderationCase.post_id) {
        const { error } = await admin.from("posts").update({
          trashed_at: new Date().toISOString(), moderation_hold: false, moderation_original_visibility: null,
        }).eq("id", moderationCase.post_id);
        if (error) throw error;
      }
      if ((decision === "warning" || decision === "copyright_strike") && moderationCase.owner_id) {
        const { error } = await admin.from("content_enforcement_events").insert({
          case_id: caseId, post_id: moderationCase.post_id, user_id: moderationCase.owner_id,
          event_type: decision === "warning" ? "warning" : "copyright_strike",
          reason: note, evidence_url: evidenceUrl || null,
        });
        if (error) throw error;
      }
      await log("content_moderation", caseId, "moderation_" + decision, moderationCase.owner_id, {
        post_id: moderationCase.post_id, match_type: moderationCase.match_type, evidence_url: evidenceUrl || null,
      });
      return reply({ success: true, message: decision === "clear" ? "No policy violation was found. The case has been cleared." : decision === "remove" ? "The post has been moved to Trash." : decision === "warning" ? "A warning has been recorded for the user." : "A Copyright Strike has been recorded with evidence." });
    }

    if (action === "post_soft_delete" || action === "post_restore" || action === "post_permanent_delete") {
      const postId = String(body.postId || "");
      if (!validUuid(postId)) return reply({ success: false, error: "Invalid post ID." }, 400);
      const { data: post, error: postError } = await admin.from("posts").select("id,user_id,media_url").eq("id", postId).maybeSingle();
      if (postError) throw postError;
      if (!post) return reply({ success: false, error: "Post not found." }, 404);
      if (action === "post_soft_delete") {
        const { error } = await admin.from("posts").update({ trashed_at: new Date().toISOString() }).eq("id", postId);
        if (error) throw error;
      } else if (action === "post_restore") {
        const { error } = await admin.from("posts").update({ trashed_at: null, archived_at: null }).eq("id", postId);
        if (error) throw error;
      } else {
        await removeObject("post-media", getObjectPath("post-media", post.media_url));
        const { error } = await admin.from("posts").delete().eq("id", postId);
        if (error) throw error;
      }
      await log("post", postId, action, post.user_id);
      return reply({ success: true, message: action === "post_soft_delete" ? "The post has been moved to Trash." : action === "post_restore" ? "The post has been restored." : "The post has been permanently deleted." });
    }

    if (action === "comment_soft_delete" || action === "comment_restore" || action === "comment_permanent_delete") {
      const commentId = String(body.commentId || "");
      if (!validUuid(commentId)) return reply({ success: false, error: "Invalid comment ID." }, 400);
      const { data: comment, error: commentError } = await admin.from("comments").select("id,user_id").eq("id", commentId).maybeSingle();
      if (commentError) throw commentError;
      if (!comment) return reply({ success: false, error: "Comment not found." }, 404);
      if (action === "comment_soft_delete") {
        const { error } = await admin.from("comments").update({ trashed_at: new Date().toISOString() }).eq("id", commentId);
        if (error) throw error;
      } else if (action === "comment_restore") {
        const { error } = await admin.from("comments").update({ trashed_at: null }).eq("id", commentId);
        if (error) throw error;
      } else {
        const { error } = await admin.from("comments").delete().eq("id", commentId);
        if (error) throw error;
      }
      await log("comment", commentId, action, comment.user_id);
      return reply({ success: true, message: action === "comment_soft_delete" ? "The comment has been moved to Trash." : action === "comment_restore" ? "The comment has been restored." : "The comment has been permanently deleted." });
    }

    if (action === "audit_delete") {
      const auditId = String(body.auditId || "");
      if (!validUuid(auditId)) return reply({ success: false, error: "Invalid Activity Log ID." }, 400);
      const { data: row, error: readError } = await admin.from("admin_audit_logs").select("id,entity_type,entity_id,target_user_id").eq("id", auditId).maybeSingle();
      if (readError) throw readError;
      if (!row) return reply({ success: false, error: "Activity Log record not found." }, 404);
      const { error } = await admin.from("admin_audit_logs").delete().eq("id", auditId);
      if (error) throw error;
      await log("audit_log", auditId, "audit_delete", row.target_user_id, { deleted_entity_type: row.entity_type, deleted_entity_id: row.entity_id });
      return reply({ success: true, message: "Activity Log record deleted." });
    }

    if (action === "kyc_review") {
      const submissionId = String(body.submissionId || "");
      const decision = String(body.decision || "");
      if (!validUuid(submissionId) || !["approved", "rejected"].includes(decision)) return reply({ success: false, error: "Invalid verification decision." }, 400);
      const { data: row, error: rowError } = await admin.from("kyc_submissions").select("user_id").eq("id", submissionId).maybeSingle();
      if (rowError) throw rowError;
      if (!row) return reply({ success: false, error: "Application not found." }, 404);
      const { error } = await admin.from("kyc_submissions").update({
        status: decision,
        review_note: String(body.note || "").trim().slice(0, 1000) || null,
        reviewed_at: new Date().toISOString(),
        reviewed_by: actorId,
      }).eq("id", submissionId);
      if (error) throw error;
      await log("verification", submissionId, "kyc_" + decision, row.user_id);
      return reply({ success: true, message: decision === "approved" ? "Face verification approved." : "The application has been rejected." });
    }

    if (action === "kyc_delete") {
      const submissionId = String(body.submissionId || "");
      if (!validUuid(submissionId)) return reply({ success: false, error: "Invalid application ID." }, 400);
      const { data: row, error: rowError } = await admin.from("kyc_submissions").select("user_id,selfie_path").eq("id", submissionId).maybeSingle();
      if (rowError) throw rowError;
      if (!row) return reply({ success: false, error: "Application not found." }, 404);
      await removeObject("kyc-documents", row.selfie_path);
      const { error } = await admin.from("kyc_submissions").delete().eq("id", submissionId);
      if (error) throw error;
      await log("verification", submissionId, action, row.user_id);
      return reply({ success: true, message: "Verification application deleted." });
    }

    return reply({ success: false, error: "Unknown Admin action." }, 400);
  } catch (error) {
    console.error("admin-control error", error);
    return reply({ success: false, error: error instanceof Error ? error.message : "The Admin action could not be completed." }, 500);
  }
});
