-- Revoking portal access used to change only portal_accounts.status, leaving pilgrims.portal_user_id in place. The app now unlinks on revoke;
-- this clears the links left behind. portal_accounts holds one row per pilgrim, and inviting again moves it from REVOKED to INVITED, so a
-- re-invited pilgrim is not matched. Safe to run again. No reverse needed: a later invitation links the person again at their next sign-in.

update public.pilgrims p
set portal_user_id = null
from public.portal_accounts a
where a.pilgrim_id = p.id
  and a.status = 'REVOKED'
  and p.portal_user_id is not null;
