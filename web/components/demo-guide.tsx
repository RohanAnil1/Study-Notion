'use client';

import { useMemo, useState } from 'react';
import { DEFAULT_SITTING, describeSitting, hoursText, type Item } from '@/lib/study';
import guide from './course-guide.module.css';
import { GuideGrid } from './guide-grid';
import styles from './public-home.module.css';
import { TimeChoice } from './time-choice';

/** A real course part way through, with the real time choice. */
export function DemoGuide({ items }: { items: Item[] }) {
  const [minutes, setMinutes] = useState(DEFAULT_SITTING);
  const [chosen, setChosen] = useState(false);
  const next = items.find((i) => !i.watched)!;
  const fit = useMemo(() => describeSitting(items, next, minutes), [items, next, minutes]);
  const watched = items.length - items.filter((i) => !i.watched).length;

  return (
    <div data-colour="1" className={styles.demo}>
      <div className={styles.try}>
        <TimeChoice minutes={minutes} onChoose={(m) => { setMinutes(m); setChosen(true); }} />
        <p className="figures" aria-live="polite"><b>{fit.headline}</b> {fit.detail}</p>
      </div>
      <GuideGrid
        id="demo" items={items} linked={false} className={chosen ? guide.chosen : ''}
        title={<>Python tutorial for beginners: {items.length} lectures, {hoursText(items.reduce((sum, i) => sum + i.seconds, 0))}</>}
        legend={[{ state: 'watched', label: `Watched (${watched})` }, { state: 'upNext', label: 'Next' }, { state: 'fits', label: 'Fits your time' }, { state: 'todo', label: 'To go' }]}
        look={(item) => {
          const order = fit.ids.indexOf(item.id);
          if (item.watched) return { state: 'watched', says: 'watched' };
          if (item.id === next.id) return { state: 'upNext', says: 'next' };
          return order >= 0 ? { state: 'fits', says: 'fits', order } : { state: 'todo', says: 'to go' };
        }}
      />
    </div>
  );
}
