"use client";

import { type ReactNode } from "react";
import { type LucideIcon } from "lucide-react";

// Fallback message for empty lists and missing records.
export function Empty({ icon: Icon, title, subtitle, action }: {
    icon: LucideIcon;
    title: string;
    subtitle: string;
    action?: ReactNode
}) {
    return <div className="empty">
        <Icon size={35} />
        <h3>
            {title}
        </h3>
        <p>
            {subtitle}
        </p>
        {action}
    </div>
}
