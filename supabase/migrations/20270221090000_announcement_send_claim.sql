-- Sending an announcement claims it first (DRAFT -> SENDING), so two clicks or two people cannot send the same broadcast twice, and it only
-- becomes SENT once the sends have been attempted. A failed send goes back to DRAFT; recipients already delivered keep delivered_at and are
-- skipped on the retry. The original status check did not allow the in-between state.
alter table public.announcements drop constraint if exists announcements_status_check;
alter table public.announcements add constraint announcements_status_check
  check (status in ('DRAFT', 'SCHEDULED', 'SENDING', 'SENT', 'CANCELLED'));

notify pgrst, 'reload schema';
