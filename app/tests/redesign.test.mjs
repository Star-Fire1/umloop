import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const source = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("the REST client uses the merged API when enabled", () => {
    assert.match(source("src/lib/api/http.ts"), /NEXT_PUBLIC_DATA_SOURCE === "api"/);
    assert.match(source("src/lib/api/http.ts"), /NEXT_PUBLIC_API_BASE_URL \|\| "\/api"/);
    assert.match(source(".env.example"), /NEXT_PUBLIC_API_BASE_URL=\/api/);
});

test("marketplace navigation and footer are shared components", () => {
    assert.match(source("src/components/layout/SiteHeader.tsx"), /site-search/);
    assert.match(source("src/components/layout/Shell.tsx"), /site-footer/);
    assert.match(source("src/components/layout/Nav.tsx"), /function BottomNav/);
});

test("screens live in App Router pages and not duplicate feature wrappers", () => {
    assert.equal(existsSync(new URL("../src/features", import.meta.url)), false);
    assert.match(source("src/app/explore/page.tsx"), /function Page\(\)/);
    assert.match(source("src/app/explore/page.tsx"), /<ItemCard /);
    assert.match(source("src/app/home/page.tsx"), /function Page\(\)/);
    assert.equal(existsSync(new URL("../src/components/ui/MarketplaceUI.tsx", import.meta.url)), false);
});

test("page and component CSS Modules are imported where used", () => {
    assert.match(source("src/app/home/page.tsx"), /import styles from "\.\/page\.module\.css"/);
    assert.match(source("src/app/explore/page.tsx"), /import styles from "\.\/page\.module\.css"/);
    assert.match(source("src/components/auth/AuthFrame.tsx"), /AuthFrame\.module\.css/);
    assert.match(source("src/components/listings/ItemCard.tsx"), /ItemCard\.module\.css/);
});

test("theme, dashboard and listing styles are retained", () => {
    const theme = source("src/styles/redesign/base.css");
    assert.match(theme, /html\[data-theme="dark"\]/);
    assert.match(source("src/styles/redesign/home.css"), /\.home-deck-layout/);
    assert.match(source("src/styles/redesign/explore.css"), /\.explore-grid-layout/);
    assert.match(source("src/styles/redesign/inbox.css"), /\.inbox-workspace/);
});
