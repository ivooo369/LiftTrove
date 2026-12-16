-- Migration 0058: Point app_notifications webhook trigger from ops-notify to alerts-notify

drop trigger if exists "trg-app-notifications-webhook" on public.app_notifications;
create trigger "trg-app-notifications-webhook"
  after insert on public.app_notifications
  for each row execute function supabase_functions.http_request(
    'https://dusbwvueyoccvifpahyy.supabase.co/functions/v1/alerts-notify',
    'POST',
    '{"Content-type":"application/json"}',
    '{}',
    '5000'
  );
