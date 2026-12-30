-- Every 10 minutes from 15:00 to 20:50 UTC, which covers 17:00 onward in summer and winter time.
-- The checker itself decides whether Brussels time is inside the training window.
select cron.schedule('check-training-status', '*/10 15-20 * * *', $$
  select net.http_post(
    url := 'https://uabafpbdfdvyrpvhwzid.supabase.co/functions/v1/check-status',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-checker-secret',
      (select decrypted_secret from vault.decrypted_secrets where name = 'checker_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 60000)
$$);
