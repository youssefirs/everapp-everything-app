-- Create community projects table
create table community_projects (
  id uuid default gen_random_uuid() primary key,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  title text not null,
  description text,
  goal_amount numeric default 0,
  raised_amount numeric default 0,
  category text, -- e.g., 'Religious', 'Real Estate', 'Charity', 'Crypto'
  created_by uuid references auth.users not null,
  status text default 'active'
);

-- Enable RLS
alter table community_projects enable row level security;

-- Policies
create policy "Community projects are viewable by everyone." on community_projects
  for select using (true);

create policy "Authenticated users can create projects." on community_projects
  for insert with check (auth.role() = 'authenticated');

create policy "Project creators can update their projects." on community_projects
  for update using (auth.uid() = created_by);

-- Create polls table
create table polls (
  id uuid default gen_random_uuid() primary key,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  project_id uuid references community_projects on delete cascade,
  question text not null,
  created_by uuid references auth.users not null,
  is_active boolean default true
);

-- Poll options
create table poll_options (
  id uuid default gen_random_uuid() primary key,
  poll_id uuid references polls on delete cascade not null,
  option_text text not null,
  votes_count integer default 0
);

-- Enable RLS on polls
alter table polls enable row level security;
alter table poll_options enable row level security;

create policy "Polls are viewable by everyone." on polls for select using (true);
create policy "Poll Options are viewable by everyone." on poll_options for select using (true);

create policy "Authenticated users can create polls." on polls
  for insert with check (auth.role() = 'authenticated');
create policy "Authenticated users can add options." on poll_options
  for insert with check (auth.role() = 'authenticated');
