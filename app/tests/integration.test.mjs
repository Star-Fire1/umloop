import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import test from "node:test";

const source = path => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("main marketplace and FAQ routes are under the frontend app", () => {
    assert.ok(existsSync(new URL("../src/app/api/[...path]/route.ts", import.meta.url)));
    assert.ok(existsSync(new URL("../src/app/api/faq/route.ts", import.meta.url)));
    assert.match(source("src/app/api/[...path]/route.ts"), /adminDb/);
    assert.match(source("src/app/api/faq/route.ts"), /adminDb/);
});

test("listing chat creation is available in API mode", () => {
    assert.match(source("src/lib/api/marketplace.ts"), /startThread:/);
    assert.match(source("src/lib/store.tsx"), /await marketplaceApi.startThread/);
    assert.match(source("src/app/api/[...path]/route.ts"), /routePath === "\/threads"/);
});

test("recycling uses Kloth links, student drop-off and the required credit", () => {
    const links = source("src/components/recycling/KlothLinks.tsx");
    const page = source("src/app/recycle/page.tsx");
    assert.match(links, /https:\/\/www\.klothcircularity\.com\/recyclableitems/);
    assert.match(links, /https:\/\/www\.klothcircularity\.com\/bin-map/);
    assert.match(links, /Recycling information provided by Kloth Cares \(Kloth Malaysia Sdn\. Bhd\.\)\./);
    assert.match(page, /bring the accepted items yourself/);
    assert.match(source("src/app/recycle/guide/page.tsx"), /accepted items/);
    assert.match(source("src/app/item/[id]/page.tsx"), /<KlothLinks compact \/>/);
});

test("auth is not based on a forged header or public session secret", () => {
    const route = source("src/app/api/[...path]/route.ts");
    assert.doesNotMatch(route, /x-um-email/);
    assert.doesNotMatch(route, /umloop-hmac-session-signing-secret-v1/);
    assert.match(route, /SESSION_SECRET must contain at least 32 characters/);
    assert.match(route, /decoded\.email_verified !== true/);
});

test("chat and Wanted records use explicit participants", () => {
    const route = source("src/app/api/[...path]/route.ts");
    assert.match(route, /where\("participants", "array-contains"/);
    assert.match(route, /new FieldPath\("unreadBy", caller\)/);
    assert.match(route, /thread-wanted-/);
});
