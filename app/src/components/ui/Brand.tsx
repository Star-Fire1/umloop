"use client";

// Shared wordmark for headers and sign-in screens.
export function Brand({ compact = false }: { compact?: boolean }) {
    return <span className={compact ? "brand compact" : "brand"}>
        <span>LOOP</span>
        <strong>UM</strong>
    </span>
}
