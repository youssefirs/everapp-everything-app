import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
import * as path from 'path';

// Load env vars
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceRole) {
    console.error('Missing Supabase URL or Service Role Key in .env.local');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceRole, {
    auth: { autoRefreshToken: false, persistSession: false }
});

const users = [
    { email: 'carly@everapp.com', name: 'Carly' },
    { email: 'youssef@everapp.com', name: 'Youssef' },
    { email: 'driss@everapp.com', name: 'Driss' },
    { email: 'halah@everapp.com', name: 'Halah' },
    { email: 'bob@everapp.com', name: 'Bob' },
    { email: 'alice@everapp.com', name: 'Alice' },
    { email: 'spartacus@everapp.com', name: 'Spartacus' },
    { email: 'rebecca@everapp.com', name: 'Rebecca' }
];

async function seedData() {
    console.log('Seeding users via Supabase Admin API...');
    for (const u of users) {
        try {
            const { error } = await supabase.auth.admin.createUser({
                email: u.email,
                password: 'password123',
                email_confirm: true,
                user_metadata: { full_name: u.name }
            });

            if (error && error.message.includes('already been registered')) {
                console.log(`User ${u.email} already exists.`);
            } else if (error) {
                console.error(`Error creating ${u.email}:`, error);
            } else {
                console.log(`Created user ${u.email}`);
            }
        } catch (e) {
            console.error(e);
        }
    }

    console.log('Fetching created users to seed channels and DMs...');
    const { data: { users: allUsers }, error: fetchError } = await supabase.auth.admin.listUsers();

    if (fetchError || !allUsers || allUsers.length === 0) {
        console.error('Failed to fetch users or no users found.');
        return;
    }

    const firstUser = allUsers[0].id;
    const carly = allUsers.find(u => u.email === 'carly@everapp.com')?.id;
    const youssef = allUsers.find(u => u.email === 'youssef@everapp.com')?.id;

    // Seed Global Channel
    await supabase.from('channels').upsert({
        id: '00000000-0000-0000-0000-000000000001',
        name: 'Global Lounge',
        description: 'Welcome to the Everapp global lounge.',
        is_public: true,
        created_by: firstUser
    });

    // Seed Projects
    await supabase.from('community_projects').upsert([
        {
            title: 'Build the Agentic Web',
            description: 'A community effort to transition the internet towards agentic AI. Funding will be used to host distributed LLM worker nodes for public mini-apps.',
            goal_amount: 50000.00,
            raised_amount: 12400.00,
            category: 'Technology',
            created_by: firstUser
        },
        {
            title: 'Clean Ocean Initiative',
            description: 'Removing plastic from the great pacific garbage patch by deploying drone fleets.',
            goal_amount: 100000.00,
            raised_amount: 89000.00,
            category: 'Charity',
            created_by: firstUser
        }
    ], { onConflict: 'title' });

    if (carly && youssef) {
        // Seed Connection
        await supabase.from('connections').upsert({
            user_id_1: carly,
            user_id_2: youssef,
            status: 'accepted'
        }, { onConflict: 'user_id_1,user_id_2' });

        // Seed DM Channel
        const { data: channelData } = await supabase.from('channels').insert({
            name: 'Carly & Youssef',
            description: 'Private Message',
            is_public: false,
            created_by: carly
        }).select('id').single();

        if (channelData) {
            await supabase.from('channel_members').insert([
                { channel_id: channelData.id, user_id: carly },
                { channel_id: channelData.id, user_id: youssef }
            ]);
        }
    }

    console.log('Seeding completed successfully.');
}

seedData();
