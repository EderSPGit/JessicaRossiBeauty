import test from "node:test";
import assert from "node:assert/strict";
import { cutoffIso, lastActivityIso, expiredClients, clientsWithValidGiftCards, giftEndIso, messagesToDelete, activityToDelete, RETENTION_YEARS, MAX_CLIENTS_PER_RUN } from "../functions/lib/retention.js";

const NOW = new Date("2026-12-28T10:00:00Z");
const ts = (iso) => ({ toDate: () => new Date(`${iso}T12:00:00Z`) });

test("the cut-off is exactly 3 years back", () => {
  assert.equal(RETENTION_YEARS, 3);
  assert.equal(cutoffIso(NOW), "2023-12-28");
  assert.equal(cutoffIso(new Date("2028-02-29T00:00:00Z")), "2025-03-01", "29 February in a leap year rolls over, never earlier");
});

test("the last activity is the newest dated stamp, a paper stamp's entry day, or the day the record was made", () => {
  assert.equal(lastActivityIso({ createdAt: ts("2024-01-10") }, [{ date: "2025-05-05" }, { date: "2024-02-02" }]), "2025-05-05");
  assert.equal(lastActivityIso({ createdAt: ts("2024-01-10") }, [{ date: "", createdAt: ts("2025-07-07") }]), "2025-07-07", "a paper stamp counts from the day it was entered");
  assert.equal(lastActivityIso({ createdAt: ts("2024-01-10") }, []), "2024-01-10");
  assert.equal(lastActivityIso({}, []), "", "nothing dated: unknown");
});

test("who is deleted: only clients and contacts whose last activity is more than 3 years ago", () => {
  const clients = [
    { id: "old", name: "Old Client", status: "client", createdAt: ts("2020-01-01") },
    { id: "regular", name: "Regular Client", status: "client", createdAt: ts("2020-01-01") },
    { id: "edge", name: "Edge Client", status: "client", createdAt: ts("2023-12-28") },
    { id: "justPast", name: "Just Past", status: "client", createdAt: ts("2023-12-27") },
    { id: "contact", name: "Old Contact", status: "contact", createdAt: ts("2021-06-06") },
    { id: "ignored", name: "Ignored One", status: "ignored", createdAt: ts("2019-01-01") },
    { id: "undated", name: "No Dates", status: "client" },
  ];
  const visitsByClient = new Map([["old", [{ date: "2022-03-03" }]], ["regular", [{ date: "2022-03-03" }, { date: "2026-11-01" }]]]);
  const ids = expiredClients({ clients, visitsByClient, now: NOW }).map((entry) => entry.id).sort();
  assert.deepEqual(ids, ["contact", "justPast", "old"]);
  assert.ok(MAX_CLIENTS_PER_RUN <= 100);
});

test("History lines: those older than 3 years and those that name a deleted client", () => {
  const activity = [
    { id: "a1", text: "Stamp added: Old Client, eyebrow card", createdAt: ts("2026-12-01") },
    { id: "a2", text: "Something from long ago", createdAt: ts("2022-01-01") },
    { id: "a3", text: "Stamp added: Regular Client", createdAt: ts("2026-12-02") },
    { id: "a4", text: "Added Al as client", createdAt: ts("2026-12-03") },
  ];
  assert.deepEqual(activityToDelete({ activity, deletedNames: ["Old Client", "Al"], now: NOW }).sort(), ["a1", "a2"], "a name shorter than 3 letters is never matched");
});

test("a client who still has a usable gift card is kept, whatever her stamps say (the card is kept for its 5 years)", () => {
  const cards = [
    { buyerClientId: "buyer", status: "active", balanceCents: 6000, expiresAt: "2030-01-01" },
    { buyerClientId: "spent", status: "used", balanceCents: 0, expiresAt: "2030-01-01" },
    { buyerClientId: "void", status: "void", balanceCents: 6000, expiresAt: "2030-01-01" },
    { buyerClientId: "ended", status: "active", balanceCents: 6000, expiresAt: "2026-12-27" },
    { buyerClientId: "lastday", status: "active", balanceCents: 5000, expiresAt: "2026-12-28" },
    { buyerClientId: "gone", receiverClientId: "receiver", status: "active", balanceCents: 5000, expiresAt: "2029-05-05" },
  ];
  const keep = clientsWithValidGiftCards(cards, NOW);
  assert.deepEqual([...keep].sort(), ["buyer", "gone", "lastday", "receiver"]);
  const clients = ["buyer", "spent", "void", "ended", "lastday", "receiver"].map((id) => ({ id, name: id, status: "client", createdAt: ts("2020-01-01") }));
  const ids = expiredClients({ clients, visitsByClient: new Map(), now: NOW, keepIds: keep }).map((entry) => entry.id).sort();
  assert.deepEqual(ids, ["ended", "spent", "void"]);
});

test("private gift messages go a year after the card ended (used up, ran out or cancelled), or when the card is gone; never while it can be used", () => {
  const now = new Date("2026-12-29T10:00:00Z");
  const cards = new Map([
    ["live", { status: "active", balanceCents: 5000, expiresAt: "2030-01-01" }],
    ["usedLong", { status: "active", balanceCents: 0, uses: [{ date: "2025-10-01" }, { date: "2025-11-01" }], expiresAt: "2030-01-01" }],
    ["usedRecent", { status: "active", balanceCents: 0, uses: [{ date: "2026-06-01" }], expiresAt: "2030-01-01" }],
    ["expiredLong", { status: "active", balanceCents: 1000, expiresAt: "2025-12-01" }],
    ["expiredRecent", { status: "active", balanceCents: 1000, expiresAt: "2026-06-01" }],
    ["voidLong", { status: "void", balanceCents: 100, expiresAt: "2030-01-01", updatedAt: new Date("2025-01-01T00:00:00Z") }],
  ]);
  assert.equal(giftEndIso(cards.get("live"), now), "");
  assert.equal(giftEndIso(cards.get("usedLong"), now), "2025-11-01");
  const ids = ["live", "usedLong", "usedRecent", "expiredLong", "expiredRecent", "voidLong", "gone"];
  assert.deepEqual(messagesToDelete({ messageIds: ids, cardsById: cards, now }), ["usedLong", "expiredLong", "voidLong", "gone"]);
});
