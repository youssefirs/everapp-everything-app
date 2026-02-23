import { Settings as SettingsIcon } from "lucide-react";

export default function SettingsPage() {
    return (
        <div style={{ padding: '2rem', color: 'var(--color-text)', display: 'flex', flexDirection: 'column', gap: '1rem', height: '100%' }}>
            <header style={{ borderBottom: '1px solid var(--color-border)', paddingBottom: '1rem', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <SettingsIcon size={28} color="var(--color-primary)" />
                    <h1 style={{ fontSize: '1.5rem', fontWeight: 600 }}>Settings</h1>
                </div>
                <p style={{ color: 'var(--color-text-dim)', marginTop: '0.5rem' }}>Manage your account preferences, notifications, and privacy.</p>
            </header>

            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', color: 'var(--color-text-dim)', textAlign: 'center' }}>
                <SettingsIcon size={48} style={{ opacity: 0.2, marginBottom: '1rem' }} />
                <h3>Preferences Coming Soon</h3>
                <p style={{ maxWidth: '400px', marginTop: '0.5rem' }}>
                    Global application settings are currently being integrated. Check back later.
                </p>
            </div>
        </div>
    );
}
