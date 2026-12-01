-- Whoever paused a pair can resume it on their own (decided 2026-11-30 while
-- building the person sheet, twig-mobile PR #56). If the other person paused,
-- you still ask and they say yes, and reopening an ended pair or rejoining
-- after leaving still takes both people (Architecture section 11).
--
-- Same function as in 0001_init.sql apart from the "one who paused" block.
-- create or replace keeps its grants.

create or replace function public.reconnect_relationship(p_relationship_id uuid, p_accept boolean default true)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me     uuid := public.app_uid();
  v_rel    public.relationships;
  v_mine   public.relationship_members;
  v_other  uuid;
begin
  select * into v_rel from public.relationships where id = p_relationship_id for update;
  select * into v_mine from public.relationship_members
   where relationship_id = p_relationship_id and user_id = v_me;
  if v_rel.id is null or v_mine.user_id is null then
    raise exception 'relationship not found' using errcode = 'P0002';
  end if;
  v_other := public.other_member(p_relationship_id, v_me);

  if v_rel.status = 'active' then
    raise exception 'this relationship is already active' using errcode = '22023';
  end if;
  if exists (select 1 from public.blocks b
              where (b.blocker_id = v_me and b.blocked_id = v_other)
                 or (b.blocker_id = v_other and b.blocked_id = v_me)) then
    raise exception 'this relationship cannot be reopened' using errcode = '42501';
  end if;
  if exists (select 1 from public.profiles p
              where p.id = v_other and p.state <> 'active') then
    raise exception 'this relationship cannot be reopened' using errcode = '42501';
  end if;

  -- Asking (or cancelling one's own request).
  if v_rel.reconnect_requested_by is null or v_rel.reconnect_requested_by = v_me then
    if not p_accept then
      update public.relationships set reconnect_requested_by = null where id = p_relationship_id;
      return 'cancelled';
    end if;
    -- The one who paused can resume on their own: the other person did not
    -- choose the pause, so there is nobody to ask.
    if v_rel.status = 'paused' and v_rel.status_changed_by = v_me then
      update public.relationships
         set status = 'active', activated_at = now(),
             status_changed_at = now(), status_changed_by = v_me, reconnect_requested_by = null
       where id = p_relationship_id;
      perform public.start_discovery_week(p_relationship_id);
      return 'active';
    end if;
    if v_rel.status = 'ended' and v_rel.ended_mode = 'withdrawn' and v_mine.withdrawn_at is null then
      raise exception 'only the person who left can ask to rejoin' using errcode = '42501';
    end if;
    if v_rel.status = 'ended' and exists (
         select 1 from public.relationships r
          where r.pair_key = v_rel.pair_key and r.status in ('active', 'paused')) then
      raise exception 'you are already connected in another relationship' using errcode = '23505';
    end if;
    if v_rel.reconnect_requested_by = v_me then
      return 'requested';
    end if;
    update public.relationships set reconnect_requested_by = v_me where id = p_relationship_id;
    perform public.enqueue_notification(v_other, v_me, p_relationship_id,
                                        'connections', 'reconnect_requested', p_relationship_id);
    return 'requested';
  end if;

  -- Answering the other person's request.
  if not p_accept then
    update public.relationships set reconnect_requested_by = null where id = p_relationship_id;
    return 'declined';
  end if;

  begin
    update public.relationships
       set status = 'active', ended_mode = null, activated_at = now(),
           status_changed_at = now(), status_changed_by = v_me, reconnect_requested_by = null
     where id = p_relationship_id;
  exception when unique_violation then
    raise exception 'you are already connected in another relationship' using errcode = '23505';
  end;
  update public.relationship_members set withdrawn_at = null
   where relationship_id = p_relationship_id;

  perform public.start_discovery_week(p_relationship_id);
  return 'active';
end;
$$;
