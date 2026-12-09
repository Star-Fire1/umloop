"use client";

import { type ReactNode } from "react";

// Primary call-to-action used across the forms.
export function PrimaryButton({ children, onClick, disabled = false, className = "", type = "button" }: {
    children: ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    className?: string;
    type?: "button" | "submit"
}) {
    return <button
        type={type}
        className={`primary-button ${className}`}
        onClick={onClick}
        disabled={disabled}
    >
        {children}
    </button>
}
