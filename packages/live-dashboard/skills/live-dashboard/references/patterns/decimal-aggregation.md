# Exact grouping and ratios

Use this pattern only for additive decimal and int64 measures on a complete
result. Check the provider's aggregation semantics first. Never sum ratios,
distinct counts, period-end balances or averages just because they are numeric.
For non-additive totals use the authoritative grain or a separate query.
Substitute the exact field IDs, dimensions and currency from the Binding.

For additive decimal amounts include `"decimal"` in the save libraries, for example
`["echarts","decimal"]`. The bundled `window.DashboardDecimal` accepts original decimal
and int64 strings. Never sum with parseFloat, unary + or Number, round each row to cents,
or call toFixed on a binary float. Sum each group and the grand total independently from
the original rows. Round once at display, with half ties away from zero. For example,
`"1.004" + "2.001"` as decimal amounts totals 3.005 and displays $3.01.

```js
const D = window.DashboardDecimal;
const total = D.sum(rows, 'Sales'); // replace with exact additive field ID
kpi.textContent = D.usd(total); // USD only. D.format(total, 2) for a plain amount
const plotValue = total === null ? null : Number(total); // coordinate only
```

For each group use `D.sum(groupRows, 'Sales')` on whole rows. For an array of
decimal strings already extracted from rows use `D.sum(values)` with no field ID.
For incremental totals `D.add(left, right)` adds two decimal strings exactly.
Use the same USD formatter everywhere, including KPI, insight text, table,
node and link tooltips. Keep the total as a decimal string, including its sign.
The library handles the currency symbol, grouping and rounding. Do not concatenate
`'$'` with a signed number, convert the total to Number for display or put an
extra currency symbol outside the formatter.

```js
const usd = value => window.DashboardDecimal.usd(value);
usd('-2802.21'); // -$2,802.21
usd('-0.004');   // $0.00
usd(null);       // —
```

Use the currency of the verified source. These examples apply to USD only.
D.sum skips null and returns null
when no values are present. D.format and D.usd show an em dash for null. For additive
int64 strings use D.format(D.sum(rows, 'Quantity'), 0). Handle ordinary float64 separately.

## Group original rows and compute percentages

Keep the entire group until all measures are summed. Calculate each subtotal
and grand total independently. Use decimal strings or null with D.usd and
D.format. Numeric copies are for plotting and division, never for adding money.
Use Intl.NumberFormat for a ratio of totals and guard null or zero denominators.

```js
function summarize(rows, dimension) {
  const D = window.DashboardDecimal;
  const groups = new Map();
  for (const row of rows) {
    const key = row[dimension];
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const total = D.sum(rows, 'Sales');
  const percent = new Intl.NumberFormat('en-US', {style:'percent', maximumFractionDigits:2});
  const ratio = (n,d) => n == null || !Number(d) ? '—' : percent.format(Number(n)/Number(d));
  return Array.from(groups, ([key, group]) => {
    const sales = D.sum(group, 'Sales');
    const profit = D.sum(group, 'Profit');
    return {key, sales, profit, salesLabel:D.usd(sales), share:ratio(sales,total), margin:ratio(profit,sales)};
  });
}
```

For multiple grouping dimensions use a stable tuple key, for example
`JSON.stringify([row.Region,row.Category])`. Store the original field values
for labels. Run each grouping from the latest rows received by the subscription.
