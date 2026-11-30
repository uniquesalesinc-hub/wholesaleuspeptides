const NAVY = '#05111F';
const GOLD = '#C9A84C';

const PILLARS = [
  { label: 'Made in USA',                sub: 'Compounded & lyophilized domestically' },
  { label: 'Independently Tested',         sub: 'Purity · heavy metals · endotoxins · sterility' },
  { label: 'Domestic Compounding',         sub: 'Licensed U.S. manufacturing partners' },
  { label: 'Batch Traceability',           sub: 'Lot-specific COA on every order' },
  { label: 'White Label Ready',            sub: 'Your brand. Our manufacturing.' },
  { label: 'Distribution Partner Accounts',sub: 'Wholesale access for qualified partners' },
];

export default function TrustBanner() {
  return (
    <div style={{ background: NAVY, borderTop: `1px solid rgba(201,168,76,0.15)`, borderBottom: `1px solid rgba(201,168,76,0.15)`, padding: '32px 40px' }}>
      <div style={{ maxWidth: 1280, margin: '0 auto' }}>

        {/* Pillar grid */}
        <div className="trust-pillar-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 1, background: 'rgba(201,168,76,0.08)' }}>
          {PILLARS.map(({ label, sub }) => (
            <div
              key={label}
              style={{
                background: NAVY,
                padding: '18px 14px',
                textAlign: 'center',
                borderRight: '1px solid rgba(201,168,76,0.1)',
              }}
            >
              <div style={{ width: 20, height: 2, background: GOLD, margin: '0 auto 10px' }}/>
              <div style={{ fontSize: 10, fontWeight: 700, color: GOLD, letterSpacing: 1, textTransform: 'uppercase', marginBottom: 5 }}>
                {label}
              </div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.78)', lineHeight: 1.5 }}>
                {sub}
              </div>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}
