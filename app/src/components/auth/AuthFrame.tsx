"use client";

import styles from "./AuthFrame.module.css";

import Link from "next/link";
import { Brand } from "@/components/ui/Brand";
import { useMarket } from "@/lib/store";

// Use the same campus frame for every sign-in step.
export function AuthFrame({ children }: { children: React.ReactNode }) {
    const { toast, clearToast } = useMarket();

    return <div className={`auth-screen ${styles.frame}`}>
        <div className="auth-background" aria-hidden="true" />
        <div className="auth-gradient" aria-hidden="true" />
        <main className="auth-inner">
            <header className="auth-brand-row">
                <Link href="/" className="brand-card" aria-label="UMLoop home">
                    <Brand />
                    <span>Your campus.<br />Your marketplace.</span>
                </Link>
                <span className="campus-badge">Universiti Malaya <span aria-hidden="true">·</span> Our campus, in a loop</span>
            </header>
            <section className="auth-hero-copy">
                <small>MADE FOR OUR CAMPUS</small>
                <h2>Good finds.<br />Familiar faces.<br />A better loop.</h2>
                <p>From this semester’s textbooks to someone’s next study corner. Give good things a life beyond your own.</p>
                <div className="chip-row" aria-label="Campus marketplace features">
                    <span>UM students</span><span>Campus pickup</span><span>Free to list</span>
                </div>
            </section>
            {children}
            <footer className="auth-foot">
                <span>Looking for UMLoop at your campus? <Link href="/wanted">Join Community</Link></span>
                <span><Link href="/help">Terms &amp; Privacy</Link> <span aria-hidden="true">·</span> <Link href="/help">Student community guidelines</Link></span>
            </footer>
        </main>
        {toast && <div className="auth-toast" role="status">
            {toast}
            <button type="button" onClick={clearToast} aria-label="Dismiss message">×</button>
        </div>}
    </div>;
}

// The active step has the red rule shown in the reference.
export function AuthSteps({ step }: { step: 0 | 1 | 2 }) {
    return <div className="auth-steps" aria-label="Account setup progress">
        {["UM email", "Verify", "Profile"].map((label, index) => <span
            key={label}
            className={index <= step ? "current" : ""}
            aria-current={index === step ? "step" : undefined}
        >{label}</span>)}
    </div>;
}
