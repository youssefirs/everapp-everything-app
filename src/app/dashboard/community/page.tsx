"use client";

import { useState, useEffect } from "react";
import { Hash, Plus, Globe, Shield, Coins, BarChart3, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import "./page.css";

interface Project {
    id: string;
    title: string;
    description: string;
    goal_amount: number;
    raised_amount: number;
    category: string;
}

export default function CommunityPage() {
    const [projects, setProjects] = useState<Project[]>([]);
    const supabase = createClient();

    useEffect(() => {
        const fetchProjects = async () => {
            const { data } = await supabase
                .from("community_projects")
                .select("*")
                .order("created_at", { ascending: false });

            if (data) setProjects(data);
        };

        fetchProjects();
    }, []);

    return (
        <div className="community-layout">
            {/* Community Sidebar */}
            <div className="community-sidebar">
                <div className="community-header">
                    <h2>Hubs & Mini-Apps</h2>
                </div>
                <div className="community-list">
                    <button className="community-item active">
                        <Globe size={18} />
                        <span>Discover</span>
                    </button>
                    <button className="community-item">
                        <Coins size={18} />
                        <span>Fundraising</span>
                    </button>
                    <button className="community-item">
                        <BarChart3 size={18} />
                        <span>Active Polls</span>
                    </button>
                    <button className="community-item">
                        <Shield size={18} />
                        <span>Moderation DAO</span>
                    </button>
                </div>
            </div>

            {/* Main Discover Area */}
            <div className="community-area">
                <header className="community-area-header">
                    <div>
                        <h2>Community Discover</h2>
                        <p>Find, fund, and engage with mini-apps and projects.</p>
                    </div>
                    <button className="btn btn-primary btn-sm">
                        <Plus size={16} />
                        New Project
                    </button>
                </header>

                <div className="projects-grid">
                    {projects.length === 0 ? (
                        <div className="empty-state">
                            <Users size={48} className="empty-icon" />
                            <h3>No projects found</h3>
                            <p>Be the first to create a community project or fundraiser!</p>
                        </div>
                    ) : (
                        projects.map((project) => (
                            <div key={project.id} className="project-card">
                                <div className="project-badge">{project.category || 'General'}</div>
                                <h3>{project.title}</h3>
                                <p className="project-desc">{project.description}</p>

                                <div className="funding-progress">
                                    <div className="funding-stats">
                                        <span>${project.raised_amount} raised</span>
                                        <span className="goal">of ${project.goal_amount}</span>
                                    </div>
                                    <div className="progress-bar-bg">
                                        <div
                                            className="progress-bar-fill"
                                            style={{
                                                width: `${Math.min((project.raised_amount / (project.goal_amount || 1)) * 100, 100)}%`
                                            }}
                                        />
                                    </div>
                                </div>

                                <div className="project-actions">
                                    <button className="btn btn-secondary btn-sm full-width">View Details</button>
                                    <button className="btn btn-primary btn-sm full-width">Fund</button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}
