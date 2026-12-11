-- Fly Club: per-card scores for the public pages (TV display and results page).
-- Run ONCE in Supabase > SQL Editor, after the other scripts. Shows Score, Group
-- and Flys for each of the five cards. No membership numbers are exposed.
create or replace view event_cards with (security_invoker = false) as
select
  r.event_id,
  r.shoot_class,
  r.member_id,
  s.card,
  s.score,
  s.group_score,
  s.flys
from event_results r
join entries e on e.event_id = r.event_id and e.member_id = r.member_id and e.shoot_class = r.shoot_class
join scores s on s.entry_id = e.id;

grant select on event_cards to anon, authenticated;
