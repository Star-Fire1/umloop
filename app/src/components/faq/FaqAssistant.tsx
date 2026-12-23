"use client";

import { Fragment, useState, type FormEvent } from "react";
import { HelpCircle, Send, X } from "lucide-react";
import styles from "./FaqAssistant.module.css";

type FaqResponse = { question: string; answer: string; outcome: string };
const FAQ_ITEMS = [
    { key: "q1", title: "Who can use UMLoop?" },
    { key: "q2", title: "What categories are supported?" },
    { key: "q3", title: "How do handovers work?" },
    { key: "q4", title: "Why can't I request my own listing?" },
    { key: "q5", title: "How is reuse counted?" },
    { key: "q6", title: "How does clothing recycling work?" }
];
const COUNT_KEY = "umloop-faq-count";
const TRAILING_PUNCT_PATTERN = /[.,;:!?\]"'”’）】。，、；：！？》』]+$/;

function renderTextWithLinks(text: string) {
    const urlPattern = /(https?:\/\/[^\s<>]+)/gi;
    return text.split(urlPattern).map((part, idx) => {
        if (!/^https?:\/\//i.test(part)) return part;

        let cleanUrl = part.replace(TRAILING_PUNCT_PATTERN, "");
        while (cleanUrl.endsWith(")")) {
            const opens = (cleanUrl.match(/\(/g) || []).length;
            const closes = (cleanUrl.match(/\)/g) || []).length;
            if (closes > opens) {
                cleanUrl = cleanUrl.slice(0, -1).replace(TRAILING_PUNCT_PATTERN, "");
            } else {
                break;
            }
        }

        try {
            const parsed = new URL(cleanUrl);
            if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return part;
        } catch {
            return part;
        }

        const trailing = part.slice(cleanUrl.length);
        return (
            <Fragment key={idx}>
                <a href={cleanUrl} target="_blank" rel="noopener noreferrer">
                    {cleanUrl}
                </a>
                {trailing}
            </Fragment>
        );
    });
}

// Keep the chatbot available without leaving the marketplace.
export function FaqAssistant() {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [busy, setBusy] = useState(false);
    const [answer, setAnswer] = useState<FaqResponse | null>(null);
    const [error, setError] = useState("");
    const [count, setCount] = useState(() => {
        if (typeof window === "undefined") return 0;
        return Number(sessionStorage.getItem(COUNT_KEY) || 0);
    });

    const ask = async (faqKey?: string) => {
        if (busy || count >= 5 || (!faqKey && !query.trim())) return;
        setBusy(true);
        setError("");
        try {
            const response = await fetch("/api/faq", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    ...(faqKey ? { faqKey } : { customQuestion: query.trim() }),
                    sessionQueryCount: count
                }),
            });
            if (!response.ok) throw new Error("The help service is unavailable. Please try again.");
            const result = await response.json() as FaqResponse;
            setAnswer(result);
            if (result.outcome !== "FAILURE_USAGE_LIMIT") {
                setCount(previous => {
                    const next = previous + 1;
                    sessionStorage.setItem(COUNT_KEY, String(next));
                    return next;
                });
            }
            if (!faqKey) setQuery("");
        } catch (caught) {
            setError(caught instanceof Error ? caught.message : "Could not get an answer.");
        } finally { setBusy(false); }
    };

    const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void ask(); };
    return <div className={styles.wrapper}>
        {open && <section className={styles.panel} role="dialog" aria-modal="false" aria-label="UMLoop help assistant">
            <div className={styles.panelHeader}><div><strong>Ask UMLoop</strong><small>Campus FAQ and recycling guide</small></div><button type="button" aria-label="Close assistant" onClick={() => setOpen(false)}><X size={19} /></button></div>
            <div className={styles.body}>
                <p className={styles.note}>Choose a question or ask about UMLoop and Kloth Cares recycling.</p>
                <div className={styles.questions}>{FAQ_ITEMS.map(item => <button type="button" key={item.key} disabled={busy || count >= 5} onClick={() => void ask(item.key)}>{item.title}</button>)}</div>
                {answer && <div className={styles.answer} role="status"><b>{answer.question}</b><p>{renderTextWithLinks(answer.answer)}</p></div>}
                {error && <p role="alert" className={styles.error}>{error}</p>}
            </div>
            <form className={styles.form} onSubmit={submit}><input aria-label="Ask a UMLoop question" placeholder="Ask a question…" value={query} onChange={event => setQuery(event.target.value)} disabled={busy || count >= 5} /><button type="submit" aria-label="Send question" disabled={busy || count >= 5 || !query.trim()}><Send size={18} /></button></form>
            <small className={styles.limit}>{count}/5 questions this session</small>
        </section>}
        <button type="button" className={styles.trigger} onClick={() => setOpen(value => !value)} aria-label={open ? "Close help assistant" : "Open help assistant"} aria-expanded={open}><HelpCircle size={19} /> Help</button>
    </div>;
}
