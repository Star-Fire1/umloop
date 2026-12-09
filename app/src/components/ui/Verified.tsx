"use client";

import { ShieldCheck } from "lucide-react";

// Display the student verification badge.
export function Verified({ short = false }: { short?: boolean }) {
    return <span className="verified">
        <ShieldCheck size={14} strokeWidth={2.4} />
        {short ? "Verified UM" : "Verified UM student"}
    </span>
}
