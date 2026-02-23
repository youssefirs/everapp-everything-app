"use client"
import { useState, useEffect, useRef } from 'react';
import { Send, Hash, MoreVertical, Phone, Video, Search, Smile, MoreHorizontal, Pencil, Trash2, Bell, BellOff, Timer } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import CallModal from '@/components/CallModal';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import EmojiPicker from 'emoji-picker-react';
import './page.css';

const EphemeralTimer = ({ expiresAt, onExpire, msgId }: { expiresAt: string, onExpire: (id: string) => void, msgId: string }) => {
    const [timeLeft, setTimeLeft] = useState(() => Math.max(0, new Date(expiresAt).getTime() - Date.now()));

    useEffect(() => {
        if (timeLeft <= 0) {
            onExpire(msgId);
            return;
        }
        const interval = setInterval(() => {
            const newTime = Math.max(0, new Date(expiresAt).getTime() - Date.now());
            setTimeLeft(newTime);
            if (newTime <= 0) {
                clearInterval(interval);
                onExpire(msgId);
            }
        }, 1000);
        return () => clearInterval(interval);
    }, [expiresAt, onExpire, msgId, timeLeft]);

    if (timeLeft <= 0) return null;
    return <span style={{ fontSize: '0.75rem', color: 'var(--color-danger, #ff4c4c)', marginLeft: '8px', fontWeight: 'bold' }}>⏱️ {Math.ceil(timeLeft / 1000)}s</span>;
};

interface Reaction {
    id: string;
    emoji: string;
    user_id: string;
}

interface Message {
    id: string;
    content: string;
    user_id: string;
    created_at: string;
    edited_at?: string;
    deleted_at?: string;
    metadata?: any;
    profiles?: {
        full_name: string;
        avatar_url: string;
    };
    message_reactions?: Reaction[];
}

interface Channel {
    id: string;
    name: string;
    description: string;
    is_public: boolean;
}

export default function ChatPage() {
    const [messages, setMessages] = useState<Message[]>([]);
    const [publicChannels, setPublicChannels] = useState<Channel[]>([]);
    const [directMessages, setDirectMessages] = useState<Channel[]>([]);
    const [activeChannel, setActiveChannel] = useState<Channel | null>(null);
    const [newMessage, setNewMessage] = useState('');
    const [userId, setUserId] = useState<string | null>(null);
    const [userFullName, setUserFullName] = useState<string>('');
    const [isCalling, setIsCalling] = useState(false);

    // Emoji & Actions State
    const [reactionMenuOpenId, setReactionMenuOpenId] = useState<string | null>(null);
    const [editingMessageId, setEditingMessageId] = useState<string | null>(null);

    // Muting State
    const [mutedChannels, setMutedChannels] = useState<string[]>([]);

    // Ephemeral State
    const [isEphemeral, setIsEphemeral] = useState(false);

    // Typing Indicators State
    const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
    const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    const supabase = createClient();
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const channelRef = useRef<any>(null);

    // Scroll to bottom
    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages, typingUsers]);

    // Initial Data Fetch & Auth state
    useEffect(() => {
        const fetchChannels = async () => {
            // Get Channels
            const { data: channelsData } = await supabase
                .from('channels')
                .select('*')
                .order('created_at', { ascending: true });

            if (channelsData && channelsData.length > 0) {
                const pubs = channelsData.filter(c => c.is_public);
                const dms = channelsData.filter(c => !c.is_public);
                setPublicChannels(pubs);
                setDirectMessages(dms);
                setActiveChannel(channelsData[0] as Channel);
            }
        };

        const fetchMutedChannels = async (uid: string) => {
            const { data } = await supabase.from('user_muted_channels').select('channel_id').eq('user_id', uid);
            if (data) {
                setMutedChannels(data.map(d => d.channel_id));
            }
        };

        const fetchProfile = async (uid: string) => {
            const { data } = await supabase.from('profiles').select('full_name').eq('id', uid).single();
            if (data) setUserFullName(data.full_name);
        };

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            if (session?.user) {
                setUserId(session.user.id);
                fetchProfile(session.user.id);
                fetchMutedChannels(session.user.id);
            }
        });

        // initial fetch
        supabase.auth.getUser().then(({ data: { user } }) => {
            if (user) {
                setUserId(user.id);
                fetchProfile(user.id);
                fetchMutedChannels(user.id);
            }
        });

        fetchChannels();

        return () => {
            subscription.unsubscribe();
        };
    }, []);

    // Fetch new messages & subscribe to realtime
    useEffect(() => {
        if (!activeChannel) return;

        const fetchMessages = async () => {
            const { data: messagesData } = await supabase
                .from('messages')
                .select(`
                  *,
                  profiles(full_name, avatar_url),
                  message_reactions(id, emoji, user_id)
                `)
                .eq('channel_id', activeChannel.id)
                .order('created_at', { ascending: true });

            if (messagesData) {
                setMessages(messagesData as unknown as Message[]);
            }
        };

        fetchMessages();

        // Subscribe to realtime messages for active channel
        const msgChannel = supabase
            .channel(`room:${activeChannel.id}`, {
                config: { broadcast: { self: false } }
            })
            .on('broadcast', { event: 'typing' }, (payload) => {
                const { userId: typingId, userName, isTyping } = payload.payload;
                setTypingUsers(prev => {
                    const next = { ...prev };
                    if (isTyping) next[typingId] = userName;
                    else delete next[typingId];
                    return next;
                });
            })
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'messages',
                filter: `channel_id=eq.${activeChannel.id}`,
            }, async (payload) => {
                // Fetch profile data for the new message
                const { data: profileData } = await supabase
                    .from('profiles')
                    .select('full_name, avatar_url')
                    .eq('id', payload.new.user_id)
                    .single();

                const newMsg = {
                    ...(payload.new as any),
                    profiles: profileData,
                    message_reactions: []
                } as Message;

                setMessages((prev) => [...prev, newMsg]);
            })
            .on('postgres_changes', {
                event: 'UPDATE',
                schema: 'public',
                table: 'messages',
                filter: `channel_id=eq.${activeChannel.id}`,
            }, (payload) => {
                setMessages((prev) => prev.map(msg =>
                    msg.id === payload.new.id ? { ...msg, ...payload.new } : msg
                ));
            })
            .on('postgres_changes', {
                event: 'INSERT',
                schema: 'public',
                table: 'message_reactions',
            }, (payload) => {
                setMessages(prev => prev.map(msg => {
                    if (msg.id === payload.new.message_id) {
                        return {
                            ...msg,
                            message_reactions: [...(msg.message_reactions || []), payload.new as Reaction]
                        };
                    }
                    return msg;
                }));
            })
            .on('postgres_changes', {
                event: 'DELETE',
                schema: 'public',
                table: 'message_reactions',
            }, (payload) => {
                setMessages(prev => prev.map(msg => {
                    return {
                        ...msg,
                        message_reactions: msg.message_reactions?.filter(r => r.id !== payload.old.id) || []
                    };
                }));
            })
            .subscribe((status) => {
                if (status === 'SUBSCRIBED') {
                    channelRef.current = msgChannel;
                }
            });

        return () => {
            supabase.removeChannel(msgChannel);
            channelRef.current = null;
        };
    }, [activeChannel]);

    const handleTyping = (text: string) => {
        setNewMessage(text);

        if (!channelRef.current || !userId) return;

        // Broadcast "isTyping: true" only if we haven't recently
        if (!typingTimeoutRef.current) {
            channelRef.current.send({
                type: 'broadcast',
                event: 'typing',
                payload: { userId, userName: userFullName || 'A user', isTyping: true }
            });
        } else {
            clearTimeout(typingTimeoutRef.current);
        }

        // Auto-stop typing after 2s
        typingTimeoutRef.current = setTimeout(() => {
            channelRef.current?.send({
                type: 'broadcast',
                event: 'typing',
                payload: { userId, userName: userFullName || 'A user', isTyping: false }
            });
            typingTimeoutRef.current = null;
        }, 2000);
    };

    const handleSendMessage = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newMessage.trim() || !activeChannel || !userId) return;

        const msgContent = newMessage;
        setNewMessage(''); // optimistic clear

        // Stop typing immediately
        if (channelRef.current) {
            channelRef.current.send({
                type: 'broadcast',
                event: 'typing',
                payload: { userId, userName: userFullName || 'A user', isTyping: false }
            });
        }
        if (typingTimeoutRef.current) {
            clearTimeout(typingTimeoutRef.current);
            typingTimeoutRef.current = null;
        }

        if (editingMessageId) {
            const now = new Date().toISOString();
            // Optimistic update
            setMessages(prev => prev.map(msg =>
                msg.id === editingMessageId ? { ...msg, content: msgContent, edited_at: now } : msg
            ));

            await supabase.from('messages').update({
                content: msgContent,
                edited_at: now
            }).eq('id', editingMessageId);
            setEditingMessageId(null);
        } else {
            let meta: any = isEphemeral ? { ephemeral: true, expiresAt: new Date(Date.now() + 10000).toISOString() } : {};

            // Agentic Slash Command: /poll
            if (msgContent.startsWith('/poll ')) {
                const parts = msgContent.replace('/poll', '').trim().split('|');
                if (parts.length >= 2) {
                    meta = {
                        ...meta,
                        type: 'poll',
                        question: parts[0].trim(),
                        options: parts.slice(1).map(s => s.trim())
                    };
                }
            }

            // Optimistic insert
            const tempId = `temp-${Date.now()}`;
            const newMsg: Message = {
                id: tempId,
                content: msgContent,
                user_id: userId,
                created_at: new Date().toISOString(),
                metadata: meta,
                profiles: {
                    full_name: userFullName || 'You',
                    avatar_url: `https://api.dicebear.com/7.x/avataaars/svg?seed=${userId}`
                },
                message_reactions: []
            };
            setMessages(prev => [...prev, newMsg]);

            await supabase.from('messages').insert({
                content: msgContent,
                channel_id: activeChannel.id,
                user_id: userId,
                metadata: meta
            });
        }
    };

    const handleDeleteMessage = async (messageId: string) => {
        // Optimistic update
        setMessages(prev => prev.map(msg =>
            msg.id === messageId ? { ...msg, deleted_at: new Date().toISOString() } : msg
        ));

        await supabase.from('messages').update({
            deleted_at: new Date().toISOString()
        }).eq('id', messageId);
    };

    const handleReaction = async (messageId: string, emojiObject: any) => {
        if (!userId) return;
        const emoji = emojiObject.emoji;

        // Close immediately
        setReactionMenuOpenId(null);

        const msg = messages.find(m => m.id === messageId);
        const existingReaction = msg?.message_reactions?.find(r => r.emoji === emoji && r.user_id === userId);

        if (existingReaction) {
            // Optimistic remove
            setMessages(prev => prev.map(m =>
                m.id === messageId
                    ? { ...m, message_reactions: m.message_reactions?.filter(r => r.id !== existingReaction.id) }
                    : m
            ));
            await supabase.from('message_reactions').delete().eq('id', existingReaction.id);
        } else {
            // Optimistic add (fake ID)
            const tempId = `temp-${Date.now()}`;
            setMessages(prev => prev.map(m =>
                m.id === messageId
                    ? { ...m, message_reactions: [...(m.message_reactions || []), { id: tempId, emoji, user_id: userId }] }
                    : m
            ));
            await supabase.from('message_reactions').insert({
                message_id: messageId,
                user_id: userId,
                emoji: emoji
            });
        }
    };

    const handleToggleMute = async (channelId: string) => {
        if (!userId) return;
        const isMuted = mutedChannels.includes(channelId);

        // Optimistic update
        if (isMuted) {
            setMutedChannels(prev => prev.filter(id => id !== channelId));
            await supabase.from('user_muted_channels').delete().match({ user_id: userId, channel_id: channelId });
        } else {
            setMutedChannels(prev => [...prev, channelId]);
            await supabase.from('user_muted_channels').insert({ user_id: userId, channel_id: channelId });
        }
    };

    // Helper to group reactions to display counts
    const groupReactions = (reactions: Reaction[] = []) => {
        const grouped = reactions.reduce((acc, r) => {
            acc[r.emoji] = (acc[r.emoji] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);
        return Object.entries(grouped);
    };

    return (
        <div className="chat-layout">
            {/* Channels Sidebar */}
            <div className="channels-sidebar">
                <div className="channels-header">
                    <h2>Communities</h2>
                </div>
                <div className="channels-list">
                    {publicChannels.map((channel) => (
                        <button
                            key={channel.id}
                            className={`channel-item ${activeChannel?.id === channel.id ? 'active' : ''}`}
                            onClick={() => setActiveChannel(channel)}
                        >
                            <Hash size={18} />
                            <span>{channel.name}</span>
                        </button>
                    ))}
                </div>
                <div className="channels-header" style={{ marginTop: '1rem', paddingTop: '1rem' }}>
                    <h2>Direct Messages</h2>
                </div>
                <div className="channels-list">
                    {directMessages.map((channel) => (
                        <button
                            key={channel.id}
                            className={`channel-item ${activeChannel?.id === channel.id ? 'active' : ''}`}
                            onClick={() => setActiveChannel(channel)}
                        >
                            <span style={{ fontSize: '1.2rem', marginRight: '0.25rem' }}>💬</span>
                            <span>{channel.name.replace(' & ', ', ')}</span>
                        </button>
                    ))}
                </div>
            </div>

            {/* Main Chat Area */}
            <div className="chat-area">
                {/* Chat Header */}
                <header className="chat-header">
                    <div className="chat-title">
                        <Hash size={24} className="title-icon" />
                        <div>
                            <h2>{activeChannel?.name || 'Loading...'}</h2>
                            <p>{activeChannel?.description || 'Select a channel to start'}</p>
                        </div>
                    </div>
                    <div className="chat-actions">
                        <button
                            className={`icon-btn ${activeChannel && mutedChannels.includes(activeChannel.id) ? 'active-mute' : ''}`}
                            onClick={() => activeChannel && handleToggleMute(activeChannel.id)}
                            title={activeChannel && mutedChannels.includes(activeChannel.id) ? "Unmute Channel" : "Mute Channel"}
                        >
                            {activeChannel && mutedChannels.includes(activeChannel.id) ? <BellOff size={20} /> : <Bell size={20} />}
                        </button>
                        <button className="icon-btn" onClick={() => setIsCalling(true)}><Phone size={20} /></button>
                        <button className="icon-btn" onClick={() => setIsCalling(true)}><Video size={20} /></button>
                        <div className="search-wrap">
                            <Search size={16} />
                            <input type="text" placeholder="Search" />
                        </div>
                        <button className="icon-btn"><MoreVertical size={20} /></button>
                    </div>
                </header>

                {/* Messaging Feed */}
                <div className="messages-container" onClick={() => setReactionMenuOpenId(null)}>
                    {messages.map((msg, idx) => {
                        const isMe = msg.user_id === userId;
                        const isConsecutive = idx > 0 && messages[idx - 1].user_id === msg.user_id;
                        const groupedReacts = groupReactions(msg.message_reactions);

                        return (
                            <div key={msg.id} className={`message-wrapper ${isMe ? 'message-mine' : ''} ${isConsecutive ? 'consecutive' : ''}`}>
                                {!isMe && !isConsecutive && (
                                    <div className="message-avatar">
                                        <img src={msg.profiles?.avatar_url || 'https://api.dicebear.com/7.x/avataaars/svg?seed=' + msg.user_id} alt="Avatar" />
                                    </div>
                                )}
                                {isMe && !isConsecutive && <div className="message-spacer"></div>}

                                <div className="message-content">
                                    {!isConsecutive && (
                                        <span className="message-sender">{!isMe ? (msg.profiles?.full_name || 'Unknown User') : 'You'}</span>
                                    )}
                                    <div className="message-body-row">
                                        <div className={`message-bubble ${msg.deleted_at ? 'message-deleted' : ''} ${msg.metadata?.ephemeral ? 'ephemeral-bubble' : ''}`}>
                                            {msg.deleted_at ? (
                                                <em style={{ color: 'var(--color-text-dim)', fontStyle: 'italic' }}>[This message was deleted]</em>
                                            ) : (
                                                <>
                                                    {msg.metadata?.type === 'poll' ? (
                                                        <div className="agentic-poll-card">
                                                            <strong style={{ fontSize: '1.1rem', marginBottom: '1rem', display: 'block' }}>📊 {msg.metadata.question}</strong>
                                                            <div className="poll-options" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                                                {msg.metadata.options?.map((opt: string, i: number) => {
                                                                    const numberEmojis = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'];
                                                                    const optEmoji = numberEmojis[i] || '👍';
                                                                    const reactionCount = msg.message_reactions?.filter(r => r.emoji === optEmoji).length || 0;
                                                                    const isVoted = msg.message_reactions?.some(r => r.emoji === optEmoji && r.user_id === userId);
                                                                    return (
                                                                        <button
                                                                            key={i}
                                                                            className={`poll-option-btn ${isVoted ? 'voted' : ''}`}
                                                                            onClick={(e) => { e.stopPropagation(); handleReaction(msg.id, { emoji: optEmoji }); }}
                                                                        >
                                                                            <span className="poll-opt-text">{optEmoji} {opt}</span>
                                                                            {reactionCount > 0 && <span className="poll-count">{reactionCount}</span>}
                                                                        </button>
                                                                    )
                                                                })}
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                                            {msg.content}
                                                        </ReactMarkdown>
                                                    )}
                                                    {msg.metadata?.ephemeral && (
                                                        <EphemeralTimer expiresAt={msg.metadata.expiresAt} onExpire={handleDeleteMessage} msgId={msg.id} />
                                                    )}
                                                    {msg.edited_at && <span style={{ fontSize: '0.75rem', color: 'var(--color-text-dim)', marginLeft: '8px' }}>(edited)</span>}
                                                </>
                                            )}
                                        </div>

                                        {/* Hover Actions Menu */}
                                        {!msg.deleted_at && (
                                            <div className="message-actions-hover">
                                                <button
                                                    className="msg-action-btn"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setReactionMenuOpenId(reactionMenuOpenId === msg.id ? null : msg.id);
                                                    }}
                                                >
                                                    <Smile size={16} />
                                                </button>
                                                {isMe && (
                                                    <>
                                                        <button
                                                            className="msg-action-btn"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setEditingMessageId(msg.id);
                                                                setNewMessage(msg.content);
                                                            }}
                                                        >
                                                            <Pencil size={16} />
                                                        </button>
                                                        <button
                                                            className="msg-action-btn"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleDeleteMessage(msg.id);
                                                            }}
                                                        >
                                                            <Trash2 size={16} />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        )}
                                    </div>

                                    {/* Displays reactions beneath the bubble */}
                                    {groupedReacts.length > 0 && !msg.deleted_at && (
                                        <div className="message-reactions-row">
                                            {groupedReacts.map(([emoji, count]) => (
                                                <button
                                                    key={emoji}
                                                    className={`reaction-pill ${msg.message_reactions?.some(r => r.emoji === emoji && r.user_id === userId) ? 'reacted' : ''}`}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleReaction(msg.id, { emoji });
                                                    }}
                                                >
                                                    {emoji} <span>{count}</span>
                                                </button>
                                            ))}
                                        </div>
                                    )}

                                    {/* Emoji Picker Popup */}
                                    {reactionMenuOpenId === msg.id && (
                                        <div className="emoji-picker-container" onClick={e => e.stopPropagation()}>
                                            <EmojiPicker
                                                onEmojiClick={(e) => handleReaction(msg.id, e)}
                                                theme={'dark' as any}
                                            />
                                        </div>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                    <div ref={messagesEndRef} />
                </div>

                {/* Message Input */}
                <div className="chat-input-area">
                    {/* Typing Indicator Display */}
                    {Object.values(typingUsers).length > 0 && (
                        <div style={{ fontSize: '0.8rem', color: 'var(--color-primary)', marginBottom: '4px', fontStyle: 'italic', paddingLeft: '8px' }}>
                            {Object.values(typingUsers).join(', ')} {Object.values(typingUsers).length === 1 ? 'is' : 'are'} typing...
                        </div>
                    )}
                    {editingMessageId && (
                        <div className="editing-banner">
                            <span>Editing Message...</span>
                            <button
                                onClick={() => {
                                    setEditingMessageId(null);
                                    setNewMessage('');
                                }}
                                className="cancel-edit-btn"
                            >
                                Cancel
                            </button>
                        </div>
                    )}
                    <form className="chat-form" onSubmit={handleSendMessage}>
                        <button
                            type="button"
                            className={`attach-btn ${isEphemeral ? 'active-ephemeral' : ''}`}
                            onClick={() => setIsEphemeral(!isEphemeral)}
                            title="Toggle Ephemeral Mode (10s)"
                            style={{ color: isEphemeral ? 'var(--color-danger, #ff4c4c)' : 'currentColor', transition: 'color 0.2s' }}
                        >
                            <Timer size={18} />
                        </button>
                        <input
                            type="text"
                            placeholder={isEphemeral ? "Ephemeral Message... (10s)" : `Message #${activeChannel?.name || '...'}`}
                            value={newMessage}
                            onChange={(e) => handleTyping(e.target.value)}
                        />
                        <button type="submit" className="send-btn" disabled={!newMessage.trim()}>
                            <Send size={18} />
                        </button>
                    </form>
                </div>
            </div>

            {isCalling && activeChannel && userId && (
                <CallModal
                    channelId={activeChannel.id}
                    userId={userId}
                    isOpen={isCalling}
                    onClose={() => setIsCalling(false)}
                />
            )}
        </div>
    );
}
