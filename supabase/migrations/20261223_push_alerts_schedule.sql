-- Runs functions/push-alerts every 5 minutes, 7am to 10pm UTC (8am to 11pm in summer).
-- Apply after the function is deployed.
select cron.schedule('push-alerts', '*/5 7-22 * * *', $$
  select net.http_post(
    url := 'https://stsmantobrvejfykstrl.supabase.co/functions/v1/push-alerts',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'shortlister_cron_key')),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
