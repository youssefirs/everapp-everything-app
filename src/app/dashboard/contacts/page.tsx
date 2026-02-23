"use client"
import { useState, useEffect } from 'react';
import { Users, Search, UserPlus, Check, X, Ban, Clock } from "lucide-react";
import { createClient } from '@/lib/supabase/client';
import './page.css';

interface Profile {
    id: string;
    full_name: string;
    avatar_url: string;
    phone_number?: string;
}

interface ConnectionRow {
    id: string;
    user_id_1: string;
    user_id_2: string;
    status: 'pending' | 'accepted' | 'blocked';
    created_at: string;
    // We will join the profile data based on which ID is NOT the current user
    profile?: Profile;
}

export default function ContactsPage() {
    const [userId, setUserId] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'all' | 'pending' | 'add'>('all');

    // State
    const [connections, setConnections] = useState<ConnectionRow[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState<Profile[]>([]);
    const [isSearching, setIsSearching] = useState(false);

    const supabase = createClient();

    useEffect(() => {
        const fetchUserAndConnections = async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            setUserId(user.id);
            loadConnections(user.id);
        };
        fetchUserAndConnections();

        // Realtime Subscription
        const channel = supabase.channel('contacts-realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'connections' }, (payload) => {
                if (userId) loadConnections(userId); // Reload on any change
            })
            .subscribe();

        return () => { supabase.removeChannel(channel); };
    }, [userId]);

    const loadConnections = async (uid: string) => {
        // Fetch where user is either id_1 or id_2
        const { data, error } = await supabase
            .from('connections')
            .select('*')
            .or(`user_id_1.eq.${uid},user_id_2.eq.${uid}`);

        if (error || !data) return;

        // Manually fetch the corresponding profiles
        const enriched: ConnectionRow[] = await Promise.all(data.map(async (row: any) => {
            const otherId = row.user_id_1 === uid ? row.user_id_2 : row.user_id_1;
            const { data: profile } = await supabase.from('profiles').select('id, full_name, avatar_url').eq('id', otherId).single();
            return { ...row, profile };
        }));

        setConnections(enriched);
    };

    // Debounced Search Effect
    useEffect(() => {
        const timer = setTimeout(() => {
            if (activeTab === 'add' && searchQuery.trim()) {
                performSearch();
            } else if (activeTab === 'add' && !searchQuery.trim()) {
                setSearchResults([]);
            }
        }, 300);

        return () => clearTimeout(timer);
    }, [searchQuery, activeTab, userId]);

    const performSearch = async () => {
        if (!userId) return;
        setIsSearching(true);
        // Search profiles by full_name or phone_number, excluding self
        const { data } = await supabase
            .from('profiles')
            .select('id, full_name, avatar_url, phone_number')
            .or(`full_name.ilike.%${searchQuery}%,phone_number.ilike.%${searchQuery}%`)
            .neq('id', userId)
            .limit(10);

        setSearchResults(data || []);
        setIsSearching(false);
    };

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        performSearch();
    };

    const sendRequest = async (targetId: string) => {
        if (!userId) return;
        // Check if connection already exists
        const existing = connections.find(c => c.profile?.id === targetId);
        if (existing) return alert('Connection already exists or is pending.');

        await supabase.from('connections').insert({
            user_id_1: userId,
            user_id_2: targetId,
            status: 'pending'
        });

        // Optimistic UI handled by realtime reload
        setSearchQuery('');
        setSearchResults([]);
        setActiveTab('pending');
    };

    const acceptRequest = async (connectionId: string) => {
        await supabase.from('connections').update({ status: 'accepted' }).eq('id', connectionId);
        // Optimistic update
        setConnections(prev => prev.map(c => c.id === connectionId ? { ...c, status: 'accepted' } : c));
    };

    const rejectOrCancelRequest = async (connectionId: string) => {
        await supabase.from('connections').delete().eq('id', connectionId);
        // Optimistic update
        setConnections(prev => prev.filter(c => c.id !== connectionId));
    };

    const blockUser = async (connectionId: string) => {
        await supabase.from('connections').update({ status: 'blocked' }).eq('id', connectionId);
        setConnections(prev => prev.map(c => c.id === connectionId ? { ...c, status: 'blocked' } : c));
    };

    // Filter connections based on tabs
    const activeFriends = connections.filter(c => c.status === 'accepted');
    const pendingRequests = connections.filter(c => c.status === 'pending');
    const blockedContacts = connections.filter(c => c.status === 'blocked');

    return (
        <div className="contacts-layout">
            <header className="contacts-header">
                <div>
                    <h1>Contacts</h1>
                    <p>Manage your direct connections and pending requests.</p>
                </div>
            </header>

            <div className="contacts-tabs">
                <button className={`tab-btn ${activeTab === 'all' ? 'active' : ''}`} onClick={() => setActiveTab('all')}>
                    All Contacts <span className="badge">{activeFriends.length}</span>
                </button>
                <button className={`tab-btn ${activeTab === 'pending' ? 'active' : ''}`} onClick={() => setActiveTab('pending')}>
                    Pending <span className="badge">{pendingRequests.length}</span>
                </button>
                <button className={`tab-btn add-friend-tab ${activeTab === 'add' ? 'active' : ''}`} onClick={() => setActiveTab('add')}>
                    Add Friend
                </button>
            </div>

            <div className="contacts-content">
                {activeTab === 'all' && (
                    <div className="contact-list">
                        {activeFriends.length === 0 ? (
                            <div className="empty-state">
                                <Users size={48} />
                                <p>You have no active contacts yet.</p>
                            </div>
                        ) : (
                            activeFriends.map(conn => (
                                <div key={conn.id} className="contact-card">
                                    <div className="contact-info">
                                        <img src={conn.profile?.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${conn.profile?.id}`} alt="Avatar" />
                                        <span>{conn.profile?.full_name || 'Unknown User'}</span>
                                    </div>
                                    <div className="contact-actions">
                                        <button className="icon-btn text-danger" onClick={() => rejectOrCancelRequest(conn.id)} title="Remove Contact">
                                            <X size={18} />
                                        </button>
                                        <button className="icon-btn text-danger" onClick={() => blockUser(conn.id)} title="Block User">
                                            <Ban size={18} />
                                        </button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                )}

                {activeTab === 'pending' && (
                    <div className="contact-list">
                        {pendingRequests.length === 0 ? (
                            <div className="empty-state">
                                <Clock size={48} />
                                <p>No pending friend requests.</p>
                            </div>
                        ) : (
                            pendingRequests.map(conn => {
                                const isOutbound = conn.user_id_1 === userId;
                                return (
                                    <div key={conn.id} className="contact-card">
                                        <div className="contact-info">
                                            <img src={conn.profile?.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${conn.profile?.id}`} alt="Avatar" />
                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                <span>{conn.profile?.full_name || 'Unknown User'}</span>
                                                <span style={{ fontSize: '0.8rem', color: 'var(--color-text-dim)' }}>
                                                    {isOutbound ? 'Outgoing Request' : 'Incoming Request'}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="contact-actions">
                                            {!isOutbound && (
                                                <button className="action-btn success" onClick={() => acceptRequest(conn.id)}>
                                                    <Check size={16} /> Accept
                                                </button>
                                            )}
                                            <button className="action-btn danger" onClick={() => rejectOrCancelRequest(conn.id)}>
                                                <X size={16} /> {isOutbound ? 'Cancel' : 'Reject'}
                                            </button>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                )}

                {activeTab === 'add' && (
                    <div className="add-friend-section">
                        <h2>Discover New People</h2>
                        <form className="search-form" onSubmit={handleSearch}>
                            <div className="search-input-wrap">
                                <Search size={20} className="search-icon" />
                                <input
                                    type="text"
                                    placeholder="Search by full name..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    autoFocus
                                />
                            </div>
                            <button type="submit" className="action-btn primary" disabled={isSearching || !searchQuery.trim()}>
                                {isSearching ? 'Searching...' : 'Search'}
                            </button>
                        </form>

                        <div className="search-results">
                            {searchResults.length > 0 ? (
                                searchResults.map(profile => {
                                    // Check if connection exists
                                    const existingConn = connections.find(c => c.profile?.id === profile.id);
                                    let btnContent = <><UserPlus size={16} /> Send Request</>;
                                    let btnDisabled = false;

                                    if (existingConn) {
                                        btnDisabled = true;
                                        if (existingConn.status === 'accepted') btnContent = <>Already Friends</>;
                                        else if (existingConn.status === 'pending') btnContent = <>Pending</>;
                                        else if (existingConn.status === 'blocked') btnContent = <>Blocked</>;
                                    }

                                    return (
                                        <div key={profile.id} className="contact-card">
                                            <div className="contact-info">
                                                <img src={profile.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${profile.id}`} alt="Avatar" />
                                                <span>{profile.full_name || 'Unknown User'}</span>
                                            </div>
                                            <button
                                                className={`action-btn ${btnDisabled ? 'secondary disabled' : 'primary'}`}
                                                onClick={() => sendRequest(profile.id)}
                                                disabled={btnDisabled}
                                            >
                                                {btnContent}
                                            </button>
                                        </div>
                                    );
                                })
                            ) : (
                                searchQuery && !isSearching && (
                                    <div className="empty-state">
                                        <p>No users found matching "{searchQuery}"</p>
                                    </div>
                                )
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
