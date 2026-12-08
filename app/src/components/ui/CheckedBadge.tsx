"use client";

import { Check } from "lucide-react";
import { type ReactNode } from "react";

// Status badge with a check icon.
export function CheckedBadge({ children }: { children: ReactNode }) {
    return <span className="checked-badge">
        <Check size={15} />
        {children}
    </span>
}
