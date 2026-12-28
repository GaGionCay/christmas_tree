-- Live share links for MerryConnect. Paste into the Supabase SQL Editor and run once.
-- The table is closed to the public key; everything goes through the four functions below.
-- Anyone with a link's id can read that tree. Only the holder of its edit key can change or delete it.

create table if not exists public.shares (
  id text primary key default replace(gen_random_uuid()::text, '-', ''),
  key_hash text not null,
  tree jsonb not null check (octet_length(tree::text) < 5000000),
  rev int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.shares enable row level security; -- no policies: no direct access
revoke all on public.shares from anon, authenticated;

create or replace function public.create_share(p_key text, p_tree jsonb) returns text
language sql security definer set search_path = '' as $$
  insert into public.shares (key_hash, tree)
  values (encode(sha256(convert_to(p_key, 'utf8')), 'hex'), p_tree)
  returning id
$$;

-- null when there is no such share; the tree only when it is newer than what the caller has
create or replace function public.get_share(p_id text, p_known int default 0) returns jsonb
language sql security definer set search_path = '' as $$
  select jsonb_build_object('rev', rev, 'tree', case when rev > p_known then tree end)
  from public.shares where id = p_id
$$;

-- the new revision, or null when there is no share with this id and key
create or replace function public.update_share(p_id text, p_key text, p_tree jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.shares set tree = p_tree, rev = rev + 1, updated_at = now()
  where id = p_id and key_hash = encode(sha256(convert_to(p_key, 'utf8')), 'hex')
  returning rev into n;
  -- a ping only: viewers then fetch the tree
  if n is not null then
    perform realtime.send(jsonb_build_object('rev', n), 'updated', 'share:' || p_id, false);
  end if;
  return n;
end $$;

create or replace function public.delete_share(p_id text, p_key text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.shares
  where id = p_id and key_hash = encode(sha256(convert_to(p_key, 'utf8')), 'hex');
  if found then
    perform realtime.send(jsonb_build_object('rev', 0), 'updated', 'share:' || p_id, false);
  end if;
end $$;

revoke execute on function public.create_share(text, jsonb), public.get_share(text, int),
  public.update_share(text, text, jsonb), public.delete_share(text, text) from public;
grant execute on function public.create_share(text, jsonb), public.get_share(text, int),
  public.update_share(text, text, jsonb), public.delete_share(text, text) to anon, authenticated;
