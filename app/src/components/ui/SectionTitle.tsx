"use client";

import { type ReactNode } from "react";

// Section heading with an optional action.
export function SectionTitle({ children, action, onAction }: {
    children: ReactNode;
    action?: string;
    onAction?: () => void
}) {
    return <div className="section-title">
        <h3>
            {children}
        </h3>
        {action && <button onClick={onAction} className="text-link">
            {action}
        </button>}
    </div>
}
