"use client";

import { type ReactNode } from "react";

// Wrap an input with its label and optional hint.
export function Field({ label, children, hint }: {
    label?: string;
    children: ReactNode;
    hint?: string
}) {
    return <label className="field">
        {label && <span className="field-label">
            {label}
        </span>}
        {children}
        {hint && <span className="field-hint">
            {hint}
        </span>}
    </label>
}
