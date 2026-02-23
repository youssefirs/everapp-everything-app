-- Add advanced messaging columns to messages table
alter table public.messages add column if not exists edited_at timestamp with time zone;
alter table public.messages add column if not exists deleted_at timestamp with time zone;
alter table public.messages add column if not exists reply_to_message_id uuid references public.messages(id);
alter table public.messages add column if not exists metadata jsonb default '{}'::jsonb;

-- Create message_reactions table
create table public.message_reactions (
  id uuid default gen_random_uuid() primary key,
  message_id uuid references public.messages(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  emoji text not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  unique (message_id, user_id, emoji)
);

-- Create message_reads table for Receipts
create table public.message_reads (
  channel_id uuid references public.channels(id) on delete cascade not null,
  user_id uuid references public.profiles(id) on delete cascade not null,
  last_read_message_id uuid references public.messages(id) on delete cascade not null,
  read_at timestamp with time zone default timezone('utc'::text, now()) not null,
  primary key (channel_id, user_id)
);

-- Create user_muted_channels table
create table public.user_muted_channels (
  user_id uuid references public.profiles(id) on delete cascade not null,
  channel_id uuid references public.channels(id) on delete cascade not null,
  muted_until timestamp with time zone, -- null means forever
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  primary key (user_id, channel_id)
);

-- Enable RLS
alter table public.message_reactions enable row level security;
alter table public.message_reads enable row level security;
alter table public.user_muted_channels enable row level security;

-- Reactions Policies
create policy "Users can view reactions in visible channels" on public.message_reactions
  for select using (
    exists (
      select 1 from messages m 
      join channels c on m.channel_id = c.id
      where m.id = message_reactions.message_id
      and (c.is_public = true or c.id in (select get_user_channel_ids(auth.uid())))
    )
  );

create policy "Users can add reactions" on public.message_reactions
  for insert with check (auth.uid() = user_id);

create policy "Users can remove their own reactions" on public.message_reactions
  for delete using (auth.uid() = user_id);

-- Reads Policies
create policy "Users can view channel read receipts" on public.message_reads
  for select using (
    exists (
      select 1 from channels c 
      where c.id = message_reads.channel_id
      and (c.is_public = true or c.id in (select get_user_channel_ids(auth.uid())))
    )
  );

create policy "Users can update their own read receipts" on public.message_reads
  for insert with check (auth.uid() = user_id);
create policy "Users can update their own read receipts 2" on public.message_reads
  for update using (auth.uid() = user_id);

-- Muted Channels Policies
create policy "Users can view their own muted channels" on public.user_muted_channels
  for select using (auth.uid() = user_id);

create policy "Users can manage their muted channels" on public.user_muted_channels
  for all using (auth.uid() = user_id);

-- Realtime
alter publication supabase_realtime add table public.message_reactions;
alter publication supabase_realtime add table public.message_reads;
