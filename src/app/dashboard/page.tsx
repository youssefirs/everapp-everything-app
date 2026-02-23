"use client"
import { useState, useEffect } from "react";
import { Activity, Bell, Search, UserPlus, CheckCircle, Clock, MessageSquare, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import "./page.css"; // Ensure this uses the same css file

export default function Dashboard() {
    const [userId, setUserId] = useState<string | null>(null);
    const [unreadMessages, setUnreadMessages] = useState(0);
    const [pendingContacts, setPendingContacts] = useState(0);
    const [showNotifications, setShowNotifications] = useState(false);
    const supabase = createClient();

    useEffect(() => {
        const fetchUserAndCounts = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            setUserId(user.id);
            loadCounts(user.id);
        };
        fetchUserAndCounts();

        const channel = supabase.channel('home-badges')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => userId && loadCounts(userId))
            .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reads' }, () => userId && loadCounts(userId))
            .on('postgres_changes', { event: '*', schema: 'public', table: 'connections' }, () => userId && loadCounts(userId))
            .subscribe();

        return () => { supabase.removeChannel(channel); };
    }, [userId]);

    const loadCounts = async (uid: string) => {
        const { count: pendingCount } = await supabase
            .from('connections')
            .select('*', { count: 'exact', head: true })
            .eq('user_id_2', uid)
            .eq('status', 'pending');
        setPendingContacts(pendingCount || 0);

        const { data: reads } = await supabase.from('message_reads').select('channel_id, read_at').eq('user_id', uid);
        let totalUnread = 0;
        if (reads) {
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

    const totalNotifications = unreadMessages + pendingContacts;

    return (
        <div style={{ position: 'relative', height: '100%', display: 'flex', flexDirection: 'column' }}>
            <header className="dashboard-header">
                <div className="search-bar">
                    <Search size={18} className="search-icon" />
                    <input type="text" placeholder="Search Everapp..." className="search-input" />
                </div>

                <div className="header-actions" style={{ position: 'relative' }}>
                    <div
                        className="bell-notification"
                        onClick={() => setShowNotifications(!showNotifications)}
                    >
                        <Bell size={20} color="var(--color-text-dim)" />
                        {totalNotifications > 0 && <span className="bell-badge">{totalNotifications}</span>}
                    </div>
                    {showNotifications && (
                        <div className="notifications-flyout" style={{
                            position: 'absolute', right: 0, top: '48px', width: '300px',
                            backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)',
                            borderRadius: '12px', boxShadow: '0 8px 32px rgba(0,0,0,0.4)', zIndex: 1000,
                            padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem'
                        }}>
                            <h3 style={{ fontSize: '1rem', marginBottom: '0.5rem', borderBottom: '1px solid var(--color-border)', paddingBottom: '0.5rem' }}>Notifications</h3>
                            {totalNotifications === 0 ? (
                                <p style={{ color: 'var(--color-text-dim)', fontSize: '0.9rem', textAlign: 'center', margin: '1rem 0' }}>You're all caught up!</p>
                            ) : (
                                <>
                                    {unreadMessages > 0 && (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '0.5rem', borderRadius: '8px', backgroundColor: 'rgba(95, 51, 225, 0.1)' }}>
                                            <MessageSquare size={16} color="var(--color-primary)" />
                                            <span style={{ fontSize: '0.9rem' }}>{unreadMessages} Unread Messages</span>
                                        </div>
                                    )}
                                    {pendingContacts > 0 && (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '0.5rem', borderRadius: '8px', backgroundColor: 'rgba(231, 76, 60, 0.1)' }}>
                                            <Users size={16} color="var(--color-danger, #ff4c4c)" />
                                            <span style={{ fontSize: '0.9rem' }}>{pendingContacts} Pending Requests</span>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    )}
                    <button className="btn btn-primary btn-sm">
                        <UserPlus size={16} />
                        <span className="hide-on-mobile">Invite</span>
                    </button>
                </div>
            </header>

            <div className="dashboard-content-inner">
                <div className="welcome-banner">
                    <h1>Welcome back to Everapp.</h1>
                    <p>Your "Everything App" hub is ready. Check out the latest updates below.</p>
                </div>

                <div className="dashboard-grid">
                    <div className="card stat-card">
                        <div className="stat-icon-wrapper active">
                            <Activity size={24} />
                        </div>
                        <div className="stat-content">
                            <h3>Total Connections</h3>
                            <p className="stat-value">1,248</p>
                        </div>
                    </div>

                    <div className="card stat-card">
                        <div className="stat-icon-wrapper pending">
                            <Bell size={24} />
                        </div>
                        <div className="stat-content">
                            <h3>Pending Requests</h3>
                            <p className="stat-value">14</p>
                        </div>
                    </div>
                </div>

                <section className="recent-activity">
                    <h2 className="section-title">Recent Activity</h2>
                    <div className="activity-list card">
                        <div className="activity-item">
                            <div className="avatar-sm avatar-placeholder"></div>
                            <div className="activity-details">
                                <p><strong>Alex Chen</strong> sent you a connection request.</p>
                                <span className="activity-time">2 hours ago</span>
                            </div>
                            <div className="activity-actions">
                                <button className="btn btn-primary btn-sm">Accept</button>
                            </div>
                        </div>
                        <div className="activity-item">
                            <div className="avatar-sm avatar-placeholder"></div>
                            <div className="activity-details">
                                <p><strong>Sarah Smith</strong> transferred 50 USDC.</p>
                                <span className="activity-time">Yesterday at 4:32 PM</span>
                            </div>
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}
