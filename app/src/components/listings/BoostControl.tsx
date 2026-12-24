"use client";

import { useEffect, useId, useState } from "react";
import { AlertCircle, CheckCircle2, Clock3, Copy, Rocket, X } from "lucide-react";
import { submitBoostPayment } from "@/lib/api/boost";
import { useApi } from "@/lib/api/http";
import { useMarket } from "@/lib/store";
import type { BoostTransaction, Listing } from "@/types/marketplace";
import styles from "./BoostControl.module.css";

type Props = {
    listing: Listing;
    transactions: BoostTransaction[];
    loading: boolean;
    error: boolean;
    onSubmitted: (transaction: BoostTransaction) => void;
};

// Keep submission off until the backend makes POST /transactions/boost create
// a Pending QR payment, rather than granting a paid boost immediately.
const backendReady = process.env.NEXT_PUBLIC_BOOST_PAYMENT_ENABLED === "true";

export function BoostControl({ listing, transactions, loading, error, onSubmitted }: Props) {
    const { profile } = useMarket();
    const [open, setOpen] = useState(false);
    const [reference, setReference] = useState("");
    const [confirmed, setConfirmed] = useState(false);
    const [saving, setSaving] = useState(false);
    const [feedback, setFeedback] = useState("");
    const [submitted, setSubmitted] = useState(false);
    const [copied, setCopied] = useState(false);
    const titleId = useId();

    const completed = Boolean(listing.boosted_once || listing.is_boosted || transactions.some(tx => tx.status === "Completed"));
    const pending = transactions.some(tx => tx.status === "Pending");
    const active = Boolean(listing.is_boosted);
    const eligible = listing.status === "Available" && !listing.is_paused;
    const checking = useApi && loading;
    const historyFailed = useApi && error;
    const disabled = completed || pending || !eligible || checking || historyFailed || saving;
    const submitEnabled = backendReady && useApi && profile.loggedIn;

    useEffect(() => {
        if (!open) return;
        const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !saving) setOpen(false); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, saving]);

    const onOpen = () => { setReference(""); setConfirmed(false); setFeedback(""); setSubmitted(false); setCopied(false); setOpen(true); };
    const copyListingId = async () => {
        try { await navigator.clipboard.writeText(listing.id); setCopied(true); }
        catch { setFeedback("Copy failed. You can select the listing ID manually."); }
    };

    const submit = async () => {
        if (!submitEnabled || saving || completed || pending || !eligible || historyFailed || loading) return;
        const paymentReference = reference.trim();
        if (paymentReference.length < 4 || paymentReference.length > 120) {
            setFeedback("Enter the payment reference shown in your banking app (4–120 characters).");
            return;
        }
        if (!confirmed) { setFeedback("Confirm that you have sent RM 5 to the official UMLoop QR first."); return; }
        setSaving(true);
        setFeedback("");
        try {
            const transaction = await submitBoostPayment(listing.id, paymentReference);
            if (transaction.status !== "Pending") {
                // Do not treat a direct Completed response as proof of bank payment.
                setFeedback("The backend did not return Pending. Ask the backend team to check the payment workflow.");
                return;
            }
            onSubmitted(transaction);
            setSubmitted(true);
        } catch (caught) {
            setFeedback(caught instanceof Error ? caught.message : "Unable to submit the payment reference. Try again.");
        } finally { setSaving(false); }
    };

    let buttonText = "Boost · RM 5";
    if (checking) buttonText = "Checking…";
    else if (historyFailed) buttonText = "Boost unavailable";
    else if (pending) buttonText = "Review pending";
    else if (completed) buttonText = active ? "Boosted" : "Already boosted";
    else if (!eligible) buttonText = "Boost unavailable";

    return <>
        <button type="button" className={styles.boostButton} disabled={disabled}
            title={completed ? "Only one boost is allowed per listing" : pending ? "Payment is awaiting review" : !eligible ? "Only available, unpaused listings can be boosted" : historyFailed ? "Cannot verify boost history" : "Boost this listing for RM 5"}
            onClick={onOpen}>
            {completed ? <CheckCircle2 size={15} /> : pending ? <Clock3 size={15} /> : <Rocket size={15} />}
            {buttonText}
        </button>
        {open && <div className={styles.backdrop} onMouseDown={event => { if (!saving && event.target === event.currentTarget) setOpen(false); }}>
            <section className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby={titleId}>
                <div className={styles.top}>
                    <div><div className={styles.eyebrow}>UMLoop · QR payment</div>
                        <h2 id={titleId} className={styles.title}>Boost your listing</h2>
                        <p className={styles.item}>{listing.title}</p></div>
                    <button className={styles.close} type="button" aria-label="Close boost dialog" disabled={saving} onClick={() => setOpen(false)}><X size={18} /></button>
                </div>
                {submitted ? <div className={styles.confirmation} role="status"><CheckCircle2 size={30} />
                    <h3>Payment sent for review</h3><p>We have recorded your payment reference. Your listing will only be promoted after the team verifies the transfer.</p>
                    <button type="button" className="primary-button" onClick={() => setOpen(false)}>Done</button>
                </div> : <>
                    <div className={styles.amount}><span>One boost · 7 days once approved</span><strong>RM 5.00</strong></div>
                    <img className={styles.qr} src="/images/duitnow-qr-placeholder.svg" alt="Placeholder for the official UMLoop DuitNow QR code" />
                    <p className={styles.hint}><strong>QR placeholder.</strong> Do not pay with this image. The team must replace it with the official UMLoop merchant QR before payments open.</p>
                    <div className={styles.instructions}>Scan the official QR in your banking app, transfer <strong>RM 5.00</strong>, then enter the transaction reference below. Keep your receipt until the transfer is checked.</div>
                    <label className={styles.label} htmlFor={`${titleId}-ref`}>Bank transfer reference</label>
                    <input className={styles.reference} id={`${titleId}-ref`} value={reference} maxLength={120} placeholder="Reference from your bank receipt" onChange={event => setReference(event.target.value)} autoComplete="off" />
                    <label className={styles.checkboxRow}><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /> <span>I have transferred RM 5.00 using the official UMLoop QR.</span></label>
                    {!submitEnabled && <div className={styles.warning} role="note"><AlertCircle size={17} /> <span>QR submission is not enabled yet. The backend must first save payments as <b>Pending</b>, verify them, and block repeat boosts.</span></div>}
                    {feedback && <p className={styles.error} role="alert">{feedback}</p>}
                    <div className={styles.listingId}>Listing ID: <code>{listing.id}</code> <button type="button" onClick={() => void copyListingId()}><Copy size={14} /> {copied ? "Copied" : "Copy"}</button></div>
                    <div className={styles.actions}>
                        <button type="button" className="outline-action" disabled={saving} onClick={() => setOpen(false)}>Cancel</button>
                        <button type="button" className="primary-button" disabled={!submitEnabled || saving || !confirmed || reference.trim().length < 4} onClick={() => void submit()}>{saving ? "Submitting…" : "I've paid · Submit reference"}</button>
                    </div>
                </>}
            </section>
        </div>}
    </>;
}
