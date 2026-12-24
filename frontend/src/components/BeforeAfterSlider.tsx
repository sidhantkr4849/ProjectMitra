import { useEffect, useState } from 'react';
import { Camera } from 'lucide-react';
import { dateFmt } from '../utils/format';
import type { BeforeAfterPair } from '../types';

export function BeforeAfterSlider({ comparison }: { comparison: BeforeAfterPair }) {
  const [reveal, setReveal] = useState(50);
  useEffect(() => setReveal(50), [comparison.before.id, comparison.after.id]);

  return <section className="before-after-card" aria-label="Verified before and after photographs">
    <div className="section-title-row"><div><div className="eyebrow"><Camera size={14}/> Same site comparison</div><h3>Before and after</h3></div><span className="small muted">Drag the slider to compare</span></div>
    <div className="before-after-stage">
      <img className="before-after-image" src={comparison.after.url} alt={'Latest verified site photo: ' + comparison.after.originalName}/>
      <div className="before-after-reveal" style={{ clipPath: `inset(0 ${100 - reveal}% 0 0)` }}>
        <img className="before-after-image" src={comparison.before.url} alt={'Earliest verified site photo: ' + comparison.before.originalName}/>
      </div>
      <span className="before-after-label before">Before</span><span className="before-after-label after">After</span>
      <div className="before-after-divider" style={{ left: reveal + '%' }} aria-hidden="true"><span/></div>
    </div>
    <label className="sr-only" htmlFor="before-after-range">Reveal latest verified photograph</label>
    <input id="before-after-range" className="before-after-range" type="range" min="0" max="100" value={reveal} onChange={event => setReveal(Number(event.target.value))}/>
    <div className="before-after-dates"><span>Before · {dateFmt(comparison.before.capturedAt)}</span><span>After · {dateFmt(comparison.after.capturedAt)}</span></div>
  </section>;
}
