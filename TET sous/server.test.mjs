import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createAppServer } from "./server.mjs";

let server;
let baseUrl;

before(async () => {
  server = createAppServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

test("creates a checkout session using server-side product prices", async () => {
  const response = await fetch(`${baseUrl}/api/checkout/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      productId: "ti-boutey",
      quantity: 2,
      paymentMethod: "moncash"
    })
  });
  const session = await response.json();

  assert.equal(response.status, 201);
  assert.equal(session.totalAmount, 900);
  assert.equal(session.simulation, true);
  assert.equal(session.status, "pending");
  assert.match(session.redirectUrl, /^\/sandbox-checkout\.html\?session=/);
});

test("rejects invalid quantities, methods, and caller-supplied prices", async () => {
  for (const body of [
    { productId: "ti-boutey", quantity: 0, paymentMethod: "moncash" },
    { productId: "ti-boutey", quantity: 1, paymentMethod: "unknown" },
    { productId: "ti-boutey", quantity: 1, paymentMethod: "moncash", price: 1 },
    { productId: "ti-boutey", quantity: 1, paymentMethod: "moncash", password: "not-accepted" }
  ]) {
    const response = await fetch(`${baseUrl}/api/checkout/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    assert.equal(response.status, 400);
  }
});

test("simulates a payment result once and prevents repeat completion", async () => {
  const created = await fetch(`${baseUrl}/api/checkout/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      productId: "gwo-galon",
      quantity: 1,
      paymentMethod: "natcash"
    })
  });
  const session = await created.json();

  const completed = await fetch(`${baseUrl}/api/checkout/sessions/${session.id}/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision: "approve" })
  });
  assert.equal(completed.status, 200);
  assert.equal((await completed.json()).status, "approved_simulated");

  const repeated = await fetch(`${baseUrl}/api/checkout/sessions/${session.id}/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision: "approve" })
  });
  assert.equal(repeated.status, 409);
});

test("cash simulation requires confirmation and never reports a payment", async () => {
  const created = await fetch(`${baseUrl}/api/checkout/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      productId: "gwo-galon",
      quantity: 1,
      paymentMethod: "cash"
    })
  });
  const session = await created.json();

  const invalidDecision = await fetch(`${baseUrl}/api/checkout/sessions/${session.id}/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision: "approve" })
  });
  assert.equal(invalidDecision.status, 400);

  const confirmed = await fetch(`${baseUrl}/api/checkout/sessions/${session.id}/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision: "confirm" })
  });
  assert.equal((await confirmed.json()).status, "cash_order_simulated");
});

test("serves only the explicitly allowed website files", async () => {
  const page = await fetch(`${baseUrl}/sandbox-checkout.html`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Sandbox lokal/);

  const hiddenServerFile = await fetch(`${baseUrl}/server.mjs`);
  assert.equal(hiddenServerFile.status, 404);
});
