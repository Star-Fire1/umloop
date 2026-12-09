"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { ArrowRight, MailCheck } from "lucide-react";
import { useMarket } from "@/lib/store";
import { useApi } from "@/lib/api/http";
import { AuthFrame, AuthSteps } from "@/components/auth/AuthFrame";

// Check the six-digit code before profile setup.
export default function Page() {
    const router = useRouter();
    const { profile, verifyEmail } = useMarket();
    const [code, setCode] = useState(useApi ? "" : "248610");
    const [submitting, setSubmitting] = useState(false);
    const input = useRef<HTMLInputElement>(null);

    const submit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (code.length !== 6 || submitting) return;

        setSubmitting(true);
        try {
            if (await verifyEmail(code)) router.push("/onboarding");
        } finally {
            setSubmitting(false);
        }
    };

    return <AuthFrame>
        <form className="auth-card auth-step-card verify-card" onSubmit={submit}>
            <AuthSteps step={1} />
            <MailCheck className="auth-feature-icon" size={27} strokeWidth={1.7} />
            <h1>Check your UM inbox</h1>
            <p>Enter the 6-digit code sent to:</p>
            <strong>{profile.email || "your UM student email"}</strong>
            <div className="digit-boxes" onClick={() => input.current?.focus()} aria-hidden="true">
                {Array.from({ length: 6 }, (_, index) => <span key={index} className={index === Math.min(code.length, 5) ? "active" : ""}>{code[index] || ""}</span>)}
            </div>
            <input
                ref={input}
                className="sr-input"
                aria-label="Six-digit email verification code"
                value={code}
                maxLength={6}
                onChange={event => setCode(event.target.value.replace(/\D/g, ""))}
                inputMode="numeric"
                autoComplete="one-time-code"
                required
            />
            {!useApi && <small className="verify-hint">Demo code: 248610 · No email is sent.</small>}
            <button type="submit" className="primary-button" disabled={code.length !== 6 || submitting}>
                Verify email <ArrowRight size={17} />
            </button>
            <div className="auth-small-links">
                <span>{useApi ? "Check your inbox for the code." : "Demo verification"}</span>
                <Link href="/">Change email</Link>
            </div>
        </form>
    </AuthFrame>;
}
