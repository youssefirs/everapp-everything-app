-- Create channel_members table for private channels (DMs)
create table channel_members (
  channel_id uuid references channels on delete cascade not null,
  user_id uuid references public.profiles on delete cascade not null,
  joined_at timestamp with time zone default timezone('utc'::text, now()) not null,
  role text default 'member',
  primary key (channel_id, user_id)
);

-- Create connections table for contacts (friends list)
create table connections (
  id uuid default gen_random_uuid() primary key,
  user_id_1 uuid references public.profiles on delete cascade not null,
  user_id_2 uuid references public.profiles on delete cascade not null,
  status text default 'pending', -- 'pending', 'accepted', 'blocked'
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  
  -- Ensure unique connection pair regardless of order
  constraint unique_connection unique (user_id_1, user_id_2),
  constraint forbid_self_connection check (user_id_1 != user_id_2)
);

-- Enable RLS
alter table channel_members enable row level security;
alter table connections enable row level security;

-- Helper function to bypass RLS and get a user's joined channel IDs securely
create or replace function get_user_channel_ids(uid uuid)
returns setof uuid
language sql
security definer
set search_path = public
as $$
  select channel_id from channel_members where user_id = uid;
$$;

-- Channel Members Policies
create policy "Users can view members of channels they are in." on channel_members
  for select using (
    channel_id in (select get_user_channel_ids(auth.uid()))
  );

create policy "Users can join public channels." on channel_members
  for insert with check (
    auth.uid() = user_id 
    and 
    exists (select 1 from channels c where c.id = channel_members.channel_id and c.is_public = true)
  );

-- Connections Policies
create policy "Users can view their own connections." on connections
  for select using (auth.uid() = user_id_1 or auth.uid() = user_id_2);

create policy "Users can initiate connections." on connections
  for insert with check (auth.uid() = user_id_1 or auth.uid() = user_id_2);

create policy "Users can update connection status." on connections
  for update using (auth.uid() = user_id_1 or auth.uid() = user_id_2);


-- UPDATE MESSAGE AND CHANNEL POLICIES FOR PRIVACY
drop policy if exists "Channels are viewable by everyone." on channels;
create policy "Channels are viewable if public or user is member." on channels
  for select using (
    is_public = true 
    or 
    id in (select get_user_channel_ids(auth.uid()))
  );

drop policy if exists "Messages are viewable by everyone." on messages;
create policy "Messages are viewable if channel public or user is member." on messages
  for select using (
    channel_id in (select id from channels where is_public = true) 
    or 
    channel_id in (select get_user_channel_ids(auth.uid()))
  );

-- Enable realtime for new tables
alter publication supabase_realtime add table channel_members;
alter publication supabase_realtime add table connections;
