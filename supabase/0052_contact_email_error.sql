-- Migration 0052: Capture Resend email delivery error details on contact_messages for troubleshooting
alter table public.contact_messages
  add column if not exists email_error text;
