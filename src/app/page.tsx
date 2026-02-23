import { Bot, MessageSquare, Wallet, Globe } from "lucide-react";
import Link from 'next/link';
import "./page.css";

export default function Home() {
  return (
    <main className="landing-page">
      <header className="header">
        <div className="container header-content">
          <div className="logo">
            <Globe className="logo-icon" />
            <h1>Everapp</h1>
          </div>
          <nav className="nav">
            <Link href="/auth" className="btn btn-secondary" style={{ textDecoration: 'none' }}>Login</Link>
            <Link href="/auth" className="btn btn-primary" style={{ textDecoration: 'none' }}>Get Started</Link>
          </nav>
        </div>
      </header>

      <section className="hero">
        <div className="container hero-content">
          <h2 className="hero-title">The Everything App</h2>
          <p className="hero-subtitle">
            Seamlessly combine Real-Time Messaging, AI Assistants, Mini-apps, and Zero-Fee Payments in one premium experience.
          </p>
          <div className="hero-actions">
            <Link href="/auth" className="btn btn-primary btn-large" style={{ textDecoration: 'none' }}>Join the Future</Link>
            <button className="btn btn-secondary btn-large">Explore Features</button>
          </div>
        </div>
      </section>

      <section className="features container">
        <div className="feature-card">
          <div className="feature-icon-wrapper">
            <MessageSquare className="feature-icon" />
          </div>
          <h3>Real-Time Comms</h3>
          <p>Ultra-fast WebSockets with voice, video, and community channels.</p>
        </div>
        <div className="feature-card">
          <div className="feature-icon-wrapper">
            <Bot className="feature-icon" />
          </div>
          <h3>Agentic AI</h3>
          <p>Personalized LLMs that moderate, raise funds, and build workflows.</p>
        </div>
        <div className="feature-card">
          <div className="feature-icon-wrapper">
            <Wallet className="feature-icon" />
          </div>
          <h3>Borderless Payments</h3>
          <p>Bank, Card, or Crypto—frictionless transactions with zero fees.</p>
        </div>
      </section>
    </main>
  );
}
