-- Her replies from the birthday page.
create table if not exists public.replies (
  id uuid primary key default gen_random_uuid(),
  message text not null check (char_length(message) between 1 and 4000),
  created_at timestamptz not null default now()
);

alter table public.replies enable row level security;

-- The public page may add a reply. There is deliberately no select policy,
-- so the anon key can never read anyone's messages back.
create policy "page can insert replies"
  on public.replies for insert
  to anon
  with check (true);
