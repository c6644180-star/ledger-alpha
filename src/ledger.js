const finite = (value, label) => {
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error(`${label} must be a valid number.`);
  return number;
};

export function calculateLedger(holdings = [], transactions = []) {
  const byHolding = new Map();
  for (const tx of [...transactions].sort((a, b) =>
    String(a.transacted_on).localeCompare(String(b.transacted_on)) ||
    String(a.created_at || "").localeCompare(String(b.created_at || ""))
  )) {
    if (!tx.holding_id) continue;
    const list = byHolding.get(tx.holding_id) || [];
    list.push(tx);
    byHolding.set(tx.holding_id, list);
  }

  return holdings.map((holding) => {
    let units = finite(holding.units ?? 0, "Opening units");
    let costBasis = units * finite(holding.avg_cost ?? 0, "Opening average cost");
    let realisedPnl = 0;
    let dividends = 0;
    const history = byHolding.get(holding.id) || [];

    for (const tx of history) {
      const type = String(tx.transaction_type || "").toLowerCase();
      const qty = finite(tx.units ?? 0, "Transaction units");
      const price = finite(tx.price ?? 0, "Transaction price");
      const charges = finite(tx.charges ?? 0, "Transaction charges");
      if (qty < 0 || price < 0 || charges < 0) throw new Error("Transaction values cannot be negative.");

      if (type === "buy" || type === "sip") {
        if (qty <= 0 || price <= 0) throw new Error("Buy and SIP transactions need positive units and price.");
        units += qty;
        costBasis += qty * price + charges;
      } else if (type === "sell") {
        if (qty <= 0 || price <= 0) throw new Error("Sell transactions need positive units and price.");
        if (qty > units + 1e-8) throw new Error(`Cannot sell ${qty} units; only ${units.toFixed(4)} are available in ${holding.symbol}.`);
        const averageCost = units > 0 ? costBasis / units : 0;
        realisedPnl += qty * price - charges - qty * averageCost;
        units = Math.max(0, units - qty);
        costBasis = Math.max(0, costBasis - qty * averageCost);
      } else if (type === "dividend") {
        dividends += price - charges;
        realisedPnl += price - charges;
      } else {
        throw new Error(`Unsupported transaction type: ${type}`);
      }
    }

    const avgCost = units > 0 ? costBasis / units : 0;
    const currentPrice = finite(holding.current_price ?? 0, "Current price");
    const currentValue = units * currentPrice;
    return {
      ...holding,
      units,
      avg_cost: avgCost,
      cost_basis: costBasis,
      current_value: currentValue,
      realised_pnl: realisedPnl,
      dividends,
      unrealised_pnl: currentValue - costBasis,
      total_pnl: currentValue - costBasis + realisedPnl,
      transaction_count: history.length
    };
  });
}
