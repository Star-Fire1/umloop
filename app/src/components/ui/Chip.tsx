"use client";

import { type ReactNode } from "react";

// Shared filter and selection button.
export function Chip({ children, active = false, onClick, className = "" }: {
    children: ReactNode;
    active?: boolean;
    onClick?: () => void;
    className?: string
}) {
    return <button type="button" className={`chip ${active ? "active" : ""} ${className}`} onClick={onClick}>
        {children}
    </button>
}
