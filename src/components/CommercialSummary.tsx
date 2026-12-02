type Props = {
  marginPercentage: string;
  salesPrice: string;
  profit: string;
  updateMarginPercentage: (value: string) => void;
  updateSalesPrice: (value: string) => void;
};

export function CommercialSummary({ marginPercentage, salesPrice, profit, updateMarginPercentage, updateSalesPrice }: Props) {
  return (
    <>
      <div className="result-margin-control">
        <span>Marge (%)</span>
        <input
          aria-label="Marge percentage"
          inputMode="decimal"
          name="marginPercentage"
          onChange={(event) => updateMarginPercentage(event.target.value)}
          placeholder="0"
          step="0.01"
          type="number"
          value={marginPercentage}
        />
      </div>
      <div>
        <span>Winst</span>
        <strong>{profit}</strong>
      </div>
      <div className="result-sales-control">
        <span>Verkoopprijs (€)</span>
        <input
          aria-label="Verkoopprijs"
          inputMode="decimal"
          name="salesPrice"
          onChange={(event) => updateSalesPrice(event.target.value)}
          placeholder="0,00"
          step="0.01"
          type="number"
          value={salesPrice}
        />
      </div>
    </>
  );
}
