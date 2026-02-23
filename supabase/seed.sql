-- Enable pgcrypto if it doesn't exist
create extension if not exists pgcrypto;

-- All users, channels, communities, and private DMs are now seeded 
-- via the Node.js script located at supabase/seed-users.ts 
-- to safely utilize the @supabase/supabase-js admin client 
-- and bypass raw SQL `auth.users` validation errors.
