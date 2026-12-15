create or replace function public.get_post_protest_vote_summary(post_ids uuid[])
returns table(post_id uuid, yes_count bigint, no_count bigint, my_vote text)
language sql
stable
security definer
set search_path to ''
as $function$
  select p.id,
    count(v.id) filter (where v.vote = 'yes') as yes_count,
    count(v.id) filter (where v.vote = 'no') as no_count,
    max(v.vote) filter (where v.user_id = (select auth.uid())) as my_vote
  from public.posts p
  left join public.profiles pr on pr.id = p.user_id
  left join public.post_protest_votes v on v.post_id = p.id
  where p.id = any(coalesce(post_ids, array[]::uuid[]))
    and (select auth.uid()) is not null
    and p.archived_at is null
    and p.trashed_at is null
    and coalesce(p.moderation_hold, false) = false
    and (
      p.user_id = (select auth.uid())
      or (
        private.is_profile_visible(p.user_id)
        and coalesce(pr.profile_locked, false) = false
        and p.visibility = 'public'
      )
      or (
        private.is_profile_visible(p.user_id)
        and (
          p.visibility = 'followers'
          or (p.visibility = 'public' and coalesce(pr.profile_locked, false) = true)
        )
        and exists (
          select 1 from public.friend_requests fr
          where fr.status = 'accepted'
            and (
              (fr.sender_id = (select auth.uid()) and fr.recipient_id = p.user_id)
              or (fr.recipient_id = (select auth.uid()) and fr.sender_id = p.user_id)
            )
        )
      )
    )
  group by p.id;
$function$;