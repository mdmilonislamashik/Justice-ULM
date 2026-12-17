create or replace function private.require_registration_claim()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  claimed_id uuid;
  claim_id_text text;
  is_verified_google_signup boolean;
begin
  -- Supabase controls raw_app_meta_data; users cannot edit it themselves.
  -- Permit Google only when Supabase Auth has confirmed the email.
  is_verified_google_signup :=
    coalesce(new.raw_app_meta_data ->> 'provider', '') = 'google'
    and coalesce(new.raw_app_meta_data -> 'providers', '[]'::jsonb) ? 'google'
    and new.email_confirmed_at is not null
    and nullif(trim(new.email), '') is not null;

  if is_verified_google_signup then
    return new;
  end if;

  claim_id_text := new.raw_user_meta_data ->> 'registration_claim_id';
  if claim_id_text is null then
    raise exception 'Account registration must pass the Justice ULM registration check.'
      using errcode = 'P0001';
  end if;

  update public.registration_claims
     set user_id = new.id
   where id = claim_id_text::uuid
     and user_id is null
  returning id into claimed_id;

  if claimed_id is null then
    raise exception 'Invalid or already-used registration claim.'
      using errcode = 'P0001';
  end if;

  return new;
end;
$function$;

comment on function private.require_registration_claim() is
  'Requires a one-time registration claim for email signups; permits only Supabase-confirmed Google OAuth signups with a verified email.';
