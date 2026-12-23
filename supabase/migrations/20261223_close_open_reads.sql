-- bet_stats ran with its owner's rights and was readable by anyone, so it showed
-- every account's betting totals. The app doesn't use it. It now follows the
-- bets table's own rules, and only the server can read it.
alter view public.bet_stats set (security_invoker = true);
revoke all on public.bet_stats from public, anon, authenticated;

-- These are only for the edge functions, which check who is asking.
revoke execute on function public.shortlister_day_preview(date) from public, anon, authenticated;
revoke execute on function public.shortlister_race_analysis(text, timestamptz, text[]) from public, anon, authenticated;
revoke execute on function public.shortlister_save_silks(text, timestamptz, text, jsonb) from public, anon, authenticated;
