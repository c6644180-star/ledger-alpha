import test from "node:test";
import assert from "node:assert/strict";
import { calculateLedger } from "./ledger.js";

const base = [{ id: "h1", symbol: "TEST", units: 10, avg_cost: 100, current_price: 120 }];
const tx = (transaction_type, units, price, charges = 0) => ({
  holding_id: "h1", transaction_type, units, price, charges, transacted_on: "2026-01-01"
});

test("keeps legacy opening positions when there are no transactions", () => {
  const [position] = calculateLedger(base, []);
  assert.equal(position.units, 10);
  assert.equal(position.avg_cost, 100);
  assert.equal(position.unrealised_pnl, 200);
});

test("calculates weighted average cost for buys and SIPs", () => {
  const [position] = calculateLedger(base, [
    tx("buy", 10, 120, 10),
    tx("sip", 5, 110)
  ]);
  assert.equal(position.units, 25);
  assert.equal(position.cost_basis, 2760);
  assert.equal(position.avg_cost, 110.4);
});

test("calculates realised and unrealised profit after a partial sale", () => {
  const [position] = calculateLedger(base, [tx("sell", 4, 130, 2)]);
  assert.equal(position.units, 6);
  assert.equal(position.cost_basis, 600);
  assert.equal(position.realised_pnl, 118);
  assert.equal(position.unrealised_pnl, 120);
});

test("records dividends as realised income", () => {
  const [position] = calculateLedger(base, [tx("dividend", 0, 50, 5)]);
  assert.equal(position.dividends, 45);
  assert.equal(position.realised_pnl, 45);
});

test("rejects a sale larger than the available units", () => {
  assert.throws(() => calculateLedger(base, [tx("sell", 11, 120)]), /only 10/);
});

test("rejects negative transaction values", () => {
  assert.throws(() => calculateLedger(base, [tx("buy", -1, 100)]), /cannot be negative/);
});
