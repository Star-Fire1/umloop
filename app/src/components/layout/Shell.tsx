"use client";

import styles from "./Shell.module.css";

import Link from "next/link";
import { type ReactNode } from "react";
import { useMarket } from "@/lib/store";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { Header } from "@/components/layout/Header";
import { BottomNav } from "@/components/layout/Nav";
import { FaqAssistant } from "@/components/faq/FaqAssistant";

// Keep page navigation and alerts in one shared frame.
export function Shell({ title, current, back, kind, action, children, fixedAction, className = "", onSearch }: {
    title: string;
    current?: string;
    back?: string;
    kind?: "back" | "brand";
    action?: ReactNode;
    children: ReactNode;
    fixedAction?: ReactNode;
    className?: string;
    onSearch?: () => void;
}) {
    const { toast, clearToast } = useMarket();

    return <div className={`app-layout new-layout ${styles.shell} ${className}`}>
        <SiteHeader current={current || (back === "/explore" ? "/explore" : undefined)} />
        <div className="mobile-header">
            <Header title={title} back={back} kind={kind} action={action} onSearch={onSearch} />
        </div>
        <main className={`page-body ${fixedAction ? "with-fixed-action" : ""}`}>
            {children}
        </main>
        {fixedAction && <div className="fixed-action">{fixedAction}</div>}
        <footer className="site-footer">
            <span>UMLoop · Buy. Sell. Donate. Repeat.</span>
            <div><Link href="/wanted">Community</Link><Link href="/help">Terms</Link><Link href="/help">Privacy</Link><Link href="/help">Safety &amp; help</Link></div>
        </footer>
        {current && <BottomNav current={current} />}
        <FaqAssistant />
        {toast && <div className="toast" role="status" onClick={clearToast}>
            {toast}<button type="button" aria-label="Dismiss notification">×</button>
        </div>}
    </div>;
}
