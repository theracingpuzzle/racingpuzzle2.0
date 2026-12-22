-- Lets an account see the model's figures on racecards and share its live
-- prices. Separate from getting copies of its bets, though the same row holds
-- both. The Model settings tab and running results stay with the owners.
alter table shortlister.model_followers add column if not exists can_see_model boolean not null default false;

-- For the edge functions, which call it with the service role
create or replace function public.shortlister_is_model_viewer(p_user_id text)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from shortlister.model_followers f where f.user_id = p_user_id and f.can_see_model);
$$;
revoke all on function public.shortlister_is_model_viewer(text) from public, anon, authenticated;
grant execute on function public.shortlister_is_model_viewer(text) to service_role;

-- For the app: only ever answers about the account that's asking
create or replace function public.my_model_access()
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (select 1 from shortlister.model_followers f where f.user_id = auth.uid()::text and f.can_see_model);
$$;
revoke all on function public.my_model_access() from public, anon;
grant execute on function public.my_model_access() to authenticated;
