"use client"
import { useState, useEffect } from 'react';
import { Users, LayoutDashboard, Settings, LogOut, MessageSquare, Globe, Bell } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import "./page.css";

export default function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const router = useRouter();
    const supabase = createClient();

    const [userId, setUserId] = useState<string | null>(null);
    const [unreadMessages, setUnreadMessages] = useState(0);
    const [pendingContacts, setPendingContacts] = useState(0);

    // Initial Fetch
    useEffect(() => {
        const fetchUserAndCounts = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            setUserId(user.id);
            loadCounts(user.id);
        };
        fetchUserAndCounts();

        // Realtime Subscription for Badges
        const channel = supabase.channel('dashboard-badges-realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => userId && loadCounts(userId))
            .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reads' }, () => userId && loadCounts(userId))
            .on('postgres_changes', { event: '*', schema: 'public', table: 'connections' }, () => userId && loadCounts(userId))
            .subscribe();

        return () => { supabase.removeChannel(channel); };
    }, [userId]);

    const loadCounts = async (uid: string) => {
        // Fetch Pending Connections (Inbound)
        const { count: pendingCount } = await supabase
            .from('connections')
            .select('*', { count: 'exact', head: true })
            .eq('user_id_2', uid)
            .eq('status', 'pending');
        setPendingContacts(pendingCount || 0);

        // Fetch Unread Messages (Simple approach: messages not matching last read)
        // For accurate counts, we'll do a custom DB query or just rely on a generic ping.
        // For now, we will just use a simulated query counting recent unread messages 
        // across user's channels based on active message_reads timestamps.
        const { data: reads } = await supabase.from('message_reads').select('channel_id, read_at').eq('user_id', uid);
        let totalUnread = 0;

        if (reads && reads.length > 0) {
            for (const r of reads) {
                const { count } = await supabase
                    .from('messages')
                    .select('*', { count: 'exact', head: true })
                    .eq('channel_id', r.channel_id)
                    .gt('created_at', r.read_at);
                totalUnread += count || 0;
            }
        }
        setUnreadMessages(totalUnread);
    };

    const handleSignOut = async () => {
        await supabase.auth.signOut();
        router.push("/");
    };

    return (
        <div className="dashboard-layout">
            {/* Sidebar Navigation */}
            <aside className="sidebar">
                <div className="sidebar-header">
                    <div className="avatar-placeholder"></div>
                    <div className="user-info">
                        <h3>User Agent</h3>
                        <span className="status status-online">Online</span>
                    </div>
                </div>

                <nav className="sidebar-nav">
                    <Link href="/dashboard" className="nav-item active">
                        <LayoutDashboard size={20} />
                        <span>Dashboard</span>
                    </Link>
                    <Link href="/dashboard/chat" className="nav-item badge-container">
                        <MessageSquare size={20} />
                        <span>Messaging</span>
                        {unreadMessages > 0 && <span className="nav-badge">{unreadMessages}</span>}
                    </Link>
                    <Link href="/dashboard/community" className="nav-item">
                        <Globe size={20} />
                        <span>Community Hub</span>
                    </Link>
                    <Link href="/dashboard/contacts" className="nav-item badge-container">
                        <Users size={20} />
                        <span>Contacts</span>
                        {pendingContacts > 0 && <span className="nav-badge">{pendingContacts}</span>}
                    </Link>
                    <Link href="/dashboard/settings" className="nav-item">
                        <Settings size={20} />
                        <span>Settings</span>
                    </Link>
                </nav>

                <div className="sidebar-footer">
                    <button className="nav-item nav-logout" onClick={handleSignOut}>
                        <LogOut size={20} />
                        <span>Sign Out</span>
                    </button>
                </div>
            </aside>

            {/* Main Content Area */}
            <main className="dashboard-content">
                {children}
            </main>
        </div>
    );
}
