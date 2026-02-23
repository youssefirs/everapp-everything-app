-- Create channels table
create table channels (
  id uuid default gen_random_uuid() primary key,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  name text not null,
  description text,
  is_public boolean default true,
  created_by uuid references public.profiles not null
);

-- Create messages table
create table messages (
  id uuid default gen_random_uuid() primary key,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  channel_id uuid references channels on delete cascade not null,
  user_id uuid references public.profiles on delete cascade not null,
  content text not null,
  is_edited boolean default false
);

-- Enable RLS
alter table channels enable row level security;
alter table messages enable row level security;

-- Channel Policies
create policy "Channels are viewable by everyone." on channels
  for select using (true);

create policy "Authenticated users can create channels." on channels
  for insert with check (auth.role() = 'authenticated');

create policy "Channel creators can update their channels." on channels
  for update using (auth.uid() = created_by);

-- Message Policies
create policy "Messages are viewable by everyone." on messages
  for select using (true);

create policy "Authenticated users can insert messages." on messages
  for insert with check (auth.role() = 'authenticated' and auth.uid() = user_id);

create policy "Users can update their own messages." on messages
  for update using (auth.uid() = user_id);

create policy "Users can delete their own messages." on messages
  for delete using (auth.uid() = user_id);

-- Enable Realtime for messages table
alter publication supabase_realtime add table messages;
alter publication supabase_realtime add table channels;

-- Create default global channel function and trigger
create function public.create_default_global_channel()
returns void as $$
declare
  admin_user_id uuid;
begin
  -- Find earliest user to act as admin, or use a specific system UUID if needed. For now, we will create it without auth.users dependency or use a stub
  -- For a local dev environment, insert a placeholder global channel.
  insert into public.channels (id, name, description, is_public, created_by)
  values ('00000000-0000-0000-0000-000000000001', 'Global Lounge', 'Welcome to the Everapp global lounge.', true, (select id from auth.users order by created_at asc limit 1))
  on conflict (id) do nothing;
end;
$$ language plpgsql security definer;
