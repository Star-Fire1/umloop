"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { useMarket } from "@/lib/store";
import { AuthFrame, AuthSteps } from "@/components/auth/AuthFrame";

// Start the student email verification flow.
export default function Page() {
    const router = useRouter();
    const { beginVerification } = useMarket();
    const [email, setEmail] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (submitting) return;

        setSubmitting(true);
        try {
            if (await beginVerification(email)) router.push("/verify");
        } finally {
            setSubmitting(false);
        }
    };

    return <AuthFrame>
        <section className="auth-card auth-step-card welcome-card">
            <AuthSteps step={0} />
            <h1>Welcome to UMLoop</h1>
            <p className="lead">Buy. Sell. Donate. Repeat.</p>
            <form onSubmit={submit}>
                <label className="field">
                    <span className="field-label">Your UM student email</span>
                    <input
                        type="email"
                        value={email}
                        onChange={event => setEmail(event.target.value)}
                        placeholder="24078302@siswa.um.edu.my"
                        autoComplete="email"
                        required
                    />
                    <small>@siswa.um.edu.my verified students only</small>
                </label>
                <button type="submit" className="primary-button" disabled={submitting}>
                    {submitting ? "Checking email…" : "Continue"} <ArrowRight size={17} />
                </button>
            </form>
            <Link href="/home" className="secondary-button">Browse as guest <ArrowRight size={16} /></Link>
            <p className="terms-line">By continuing, you agree to <Link href="/help">Terms &amp; Privacy</Link>.</p>
        </section>
    </AuthFrame>;
}
