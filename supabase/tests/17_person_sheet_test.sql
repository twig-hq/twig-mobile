-- What the person sheet does (src/people/pairs.ts): renaming someone, muting
-- one pair, resuming a pause, blocking and unblocking. Asking to reconnect,
-- reopen and rejoin are tested in 04_lifecycle_test.sql.
begin;
\ir _helpers.psql
select plan(23);

select tests.remember('sam', tests.new_user('Sam'));
select tests.remember('mom', tests.new_user('Mom'));
select tests.remember('eve', tests.new_user('Eve'));
-- Sam invites Mom and calls her Mom; Mom joins without naming Sam
select tests.remember('rel', tests.pair(tests.v('sam'), tests.v('mom'), 'child', 'Mom'));

-- Renaming
select tests.login(tests.v('sam'));
update public.contact_labels set label = 'Mama' where owner_id = tests.v('sam') and contact_id = tests.v('mom');
select is((select label from public.contact_labels where owner_id = tests.v('sam') and contact_id = tests.v('mom')),
          'Mama', 'Sam renames Mom');
select throws_ok(
  $$update public.contact_labels set label = repeat('x', 41)
     where owner_id = tests.v('sam') and contact_id = tests.v('mom')$$,
  '23514', null, 'a name is at most 40 characters');

select tests.login(tests.v('mom'));
select is((select count(*)::int from public.contact_labels where owner_id = tests.v('mom')), 0,
          'Mom has not named Sam yet');
select lives_ok(
  $$insert into public.contact_labels (owner_id, contact_id, label) values (tests.v('mom'), tests.v('sam'), 'Sammy')$$,
  'so the first name she gives is a new row');
select is((select count(*)::int from public.contact_labels where owner_id = tests.v('sam')), 0,
          'Mom cannot see what Sam calls her');
update public.contact_labels set label = 'Hacked' where owner_id = tests.v('sam');
select tests.logout();
select is((select label from public.contact_labels where owner_id = tests.v('sam') and contact_id = tests.v('mom')),
          'Mama', 'and cannot change it');

-- Muting one pair
select tests.login(tests.v('sam'));
update public.relationship_preferences set notifications_muted = true
 where relationship_id = tests.v('rel') and user_id = tests.v('sam');
select is((select notifications_muted from public.relationship_preferences
            where relationship_id = tests.v('rel') and user_id = tests.v('sam')),
          true, 'Sam mutes the pair');
select tests.login(tests.v('mom'));
select is((select count(*)::int from public.relationship_preferences where user_id = tests.v('sam')), 0,
          'Mom cannot see that Sam muted it');
update public.relationship_preferences set notifications_muted = false where user_id = tests.v('sam');
select tests.logout();
select is((select array_agg(notifications_muted order by user_id = tests.v('sam')) from public.relationship_preferences
            where relationship_id = tests.v('rel')),
          array[false, true], 'Mom cannot unmute it for Sam, and her own side is unchanged');

-- Resuming: whoever paused can resume alone; the other person asks
select tests.login(tests.v('sam'));
select lives_ok($$select public.pause_relationship(tests.v('rel'))$$, 'Sam pauses');
select is(public.reconnect_relationship(tests.v('rel')), 'active', 'and resumes on their own');
select tests.logout();
select is(tests.outbox(tests.v('mom'), 'reconnect_requested'), 0, 'Mom is not asked anything');
select tests.login(tests.v('mom'));
select lives_ok($$select public.pause_relationship(tests.v('rel'))$$, 'Mom pauses');
select tests.login(tests.v('sam'));
select is(public.reconnect_relationship(tests.v('rel')), 'requested', 'Sam did not pause it, so Sam asks');
select tests.login(tests.v('mom'));
select is(public.reconnect_relationship(tests.v('rel')), 'active', 'Mom says yes');
select tests.login(tests.v('sam'));
select is((select status from public.relationships where id = tests.v('rel')), 'active', 'active again');

-- Blocking and unblocking
select tests.login(tests.v('sam'));
select lives_ok($$select public.end_relationship(tests.v('rel'), false, true)$$, 'Sam ends the pair and blocks Mom');
select is((select array_agg(blocked_id) from public.blocks), array[tests.v('mom')],
          'Sam sees their own block');
select tests.login(tests.v('mom'));
select is((select count(*)::int from public.blocks), 0, 'Mom does not see that Sam blocked her');
delete from public.blocks where blocker_id = tests.v('sam');
select tests.logout();
select is((select count(*)::int from public.blocks), 1, 'and cannot remove it');
select tests.login(tests.v('sam'));
delete from public.blocks where blocker_id = tests.v('sam') and blocked_id = tests.v('mom');
select is((select count(*)::int from public.blocks), 0, 'Sam unblocks Mom');
select is(public.reconnect_relationship(tests.v('rel')), 'requested',
          'Sam ended it, but reopening still takes Mom''s yes');

-- Someone outside the pair
select tests.login(tests.v('eve'));
select throws_ok(
  $$insert into public.contact_labels (owner_id, contact_id, label) values (tests.v('eve'), tests.v('sam'), 'Sam')$$,
  '42501', null, 'nobody can name a person they were never paired with');

select * from finish();
rollback;
