"use client";

import { useState } from "react";
import { Globe, ArrowRight, Github } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import "./page.css";

export default function AuthPage() {
    const [isLogin, setIsLogin] = useState(true);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [fullName, setFullName] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const router = useRouter();
    const supabase = createClient();

    const handleAuth = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setLoading(true);

        try {
            if (isLogin) {
                const { error } = await supabase.auth.signInWithPassword({
                    email,
                    password,
                });
                if (error) throw error;
                router.push("/dashboard");
            } else {
                const { error } = await supabase.auth.signUp({
                    email,
                    password,
                    options: {
                        data: {
                            full_name: fullName,
                        }
                    }
                });
                if (error) throw error;
                // Auto-login after signup is usually handled by Supabase if email confirmation is off
                router.push("/dashboard");
            }
        } catch (err: any) {
            setError(err.message || "An error occurred during authentication.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="auth-page">
            <div className="auth-container">
                <Link href="/" className="auth-logo">
                    <Globe className="logo-icon" />
                    <span>Everapp</span>
                </Link>

                <div className="auth-card">
                    <div className="auth-header">
                        <h2>{isLogin ? "Welcome Back" : "Create Account"}</h2>
                        <p>
                            {isLogin
                                ? "Sign in to continue to Everapp."
                                : "Join the everything app experience."}
                        </p>
                    </div>

                    {error && (
                        <div style={{ color: '#ef4444', backgroundColor: 'rgba(239, 68, 68, 0.1)', padding: '0.75rem', borderRadius: '0.5rem', marginBottom: '1rem', fontSize: '0.85rem' }}>
                            {error}
                        </div>
                    )}

                    <form className="auth-form" onSubmit={handleAuth}>
                        {!isLogin && (
                            <div className="input-group">
                                <label htmlFor="name">Full Name</label>
                                <input
                                    type="text"
                                    id="name"
                                    placeholder="Jane Doe"
                                    value={fullName}
                                    onChange={(e) => setFullName(e.target.value)}
                                    required={!isLogin}
                                />
                            </div>
                        )}
                        <div className="input-group">
                            <label htmlFor="email">Email address</label>
                            <input
                                type="email"
                                id="email"
                                placeholder="you@example.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                            />
                        </div>
                        <div className="input-group">
                            <label htmlFor="password">Password</label>
                            <input
                                type="password"
                                id="password"
                                placeholder="••••••••"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                        </div>
                        <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
                            {loading ? "Please wait..." : (isLogin ? "Sign In" : "Sign Up")} <ArrowRight size={18} />
                        </button>
                    </form>

                    <div className="auth-divider">
                        <span>or use test accounts</span>
                    </div>

                    <div className="auth-social" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                        <button className="btn-social" onClick={() => { setEmail('carly@everapp.com'); setPassword('password123'); setIsLogin(true); }}>
                            Carly
                        </button>
                        <button className="btn-social" onClick={() => { setEmail('youssef@everapp.com'); setPassword('password123'); setIsLogin(true); }}>
                            Youssef
                        </button>
                        <button className="btn-social" onClick={() => { setEmail('driss@everapp.com'); setPassword('password123'); setIsLogin(true); }}>
                            Driss
                        </button>
                        <button className="btn-social" onClick={() => { setEmail('halah@everapp.com'); setPassword('password123'); setIsLogin(true); }}>
                            Halah
                        </button>
                    </div>

                    <p className="auth-toggle">
                        {isLogin ? "Don't have an account?" : "Already have an account?"}{" "}
                        <button onClick={() => setIsLogin(!isLogin)} type="button">
                            {isLogin ? "Sign up" : "Log in"}
                        </button>
                    </p>
                </div>
            </div>
        </main>
    );
}
