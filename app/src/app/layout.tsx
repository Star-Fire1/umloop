// Set the base HTML layout and site metadata.
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "@/styles/layout.css";
import "@/styles/listings.css";
import "@/styles/home.css";
import "@/styles/explore.css";
import "@/styles/details.css";
import "@/styles/wishlist.css";
import "@/styles/wanted.css";
import "@/styles/forms.css";
import "@/styles/requests.css";
import "@/styles/inbox.css";
import "@/styles/activity.css";
import "@/styles/success.css";
import "@/styles/profile.css";
import "@/styles/auth.css";
import "@/styles/onboarding.css";
import "@/styles/responsive.css";
import "@/styles/theme.css";
import "@/styles/redesign/base.css";
import "@/styles/redesign/header.css";
import "@/styles/redesign/listings.css";
import "@/styles/redesign/home.css";
import "@/styles/redesign/explore.css";
import "@/styles/redesign/details.css";
import "@/styles/redesign/wanted.css";
import "@/styles/redesign/inbox.css";
import "@/styles/redesign/trading.css";
import "@/styles/redesign/account.css";
import "@/styles/redesign/other.css";
import "@/styles/redesign/auth.css";
import "@/styles/redesign/auth-forms.css";
import "@/styles/redesign/auth-shared.css";
import "@/styles/redesign/wishlist-impact.css";
import "@/styles/redesign/auth-final.css";
import "@/styles/redesign/mobile-navigation.css";
import { MarketProvider } from "@/lib/store";

export const metadata: Metadata = {

    title: "UMLoop | Buy. Sell. Donate. Repeat.",

    description: "A student-to-student marketplace for the Universiti Malaya community.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#f7f8fb" };

// Keep the store available to every page in the app.
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {

    return <html lang="en">
        <body>
            <MarketProvider>
                {children}
            </MarketProvider>
        </body>
    </html>;
}
