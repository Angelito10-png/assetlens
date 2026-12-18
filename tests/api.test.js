import { test } from "node:test";
import assert from "node:assert/strict";
import { coinInfo, ApiError } from "../src/api.js";

test("a failed CoinGecko request is retried before showing an error", async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    if (calls === 1) throw new TypeError("Failed to fetch"); // what a CORS-less 429 looks like in a browser
    return new Response(JSON.stringify({ id: "solana" }), { status: 200 });
  };
  const r = await coinInfo("solana");
  assert.equal(r.id, "solana");
  assert.equal(calls, 2);
});

test("an explicit 429 is reported as a busy API, not a broken connection", async () => {
  globalThis.fetch = async () => new Response("{}", { status: 429, headers: { "retry-after": "30" } });
  await assert.rejects(coinInfo("bitcoin-xyz"), (e) => e instanceof ApiError && e.kind === "rate_limit" && e.retryAfter === 30);
});
