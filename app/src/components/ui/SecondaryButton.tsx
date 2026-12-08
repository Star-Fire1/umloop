"use client";

import { type ReactNode } from "react";

// Secondary action with the same styling across pages.
export function SecondaryButton({ children, onClick, className = "" }: {
    children: ReactNode;
    onClick?: () => void;
    className?: string
}) {
    return <button type="button" className={`secondary-button ${className}`} onClick={onClick}>
        {children}
    </button>
}
