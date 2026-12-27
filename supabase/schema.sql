-- Run once in the Supabase SQL Editor before deploying.
create table if not exists public.review_workbooks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  headers jsonb not null,
  records jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.review_workbooks enable row level security;
revoke all on public.review_workbooks from anon, authenticated;
grant select, insert, update on public.review_workbooks to service_role;

-- Update only the selected record; simultaneous edits of other rows are preserved.
create or replace function public.save_location_review(
  workbook_id uuid, row_index integer, review_status text, field_notes text
) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if row_index < 0 or review_status not in ('Pending', 'Verified', 'Needs follow-up')
     or length(field_notes) > 20000 then
    return false;
  end if;
  update public.review_workbooks
  set records = jsonb_set(jsonb_set(records,
      array[row_index::text, 'status'], to_jsonb(review_status)),
      array[row_index::text, 'notes'], to_jsonb(field_notes)), updated_at = now()
  where id = workbook_id and row_index < jsonb_array_length(records);
  return found;
end;
$$;
revoke all on function public.save_location_review(uuid, integer, text, text) from public, anon, authenticated;
grant execute on function public.save_location_review(uuid, integer, text, text) to service_role;

-- Refresh the Data API after creating the table and RPC.
-- Full Places response caching requires permission under your Google agreement.
create table if not exists public.nearby_lookup_cache (
  cache_key text primary key,
  places jsonb not null check (jsonb_typeof(places) = 'array'),
  fetched_at timestamptz not null default now()
);
alter table public.nearby_lookup_cache enable row level security;
revoke all on public.nearby_lookup_cache from anon, authenticated;
grant select, insert, update, delete on public.nearby_lookup_cache to service_role;

notify pgrst, 'reload schema';
