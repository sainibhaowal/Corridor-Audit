const items = [
  'SWIFT MT103',
  'ISO 20022 CAMT.053',
  'SEPA SCT',
  'FEDWIRE',
  'CHAPS',
  'WISE',
  'STRIPE',
  'PAYPAL',
  'PAYONEER',
  'UPWORK',
  'QUICKBOOKS',
  'XERO',
  'NETSUITE',
  'SAP S/4HANA',
];

export function Ticker() {
  const row = [...items, ...items];

  return (
    <div className="relative overflow-hidden border-y border-lp-line py-3.5">
      <div
        className="pointer-events-none absolute inset-y-0 left-0 z-10 w-20 bg-gradient-to-r from-lp-bg to-transparent"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-y-0 right-0 z-10 w-20 bg-gradient-to-l from-lp-bg to-transparent"
        aria-hidden="true"
      />
      <div className="flex w-max animate-lp-marquee items-center gap-7 motion-reduce:animate-none">
        {row.map((item, index) => (
          <span key={`${item}-${index}`} className="flex items-center gap-7 whitespace-nowrap">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.24em] text-lp-faint">
              {item}
            </span>
            <span className="h-1 w-1 rounded-full bg-lp-accent-line" aria-hidden="true" />
          </span>
        ))}
      </div>
    </div>
  );
}
