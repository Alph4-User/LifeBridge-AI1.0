import { expandCitations } from './citations.mjs';
import React, { useEffect, useRef } from 'react';
import { createApp } from 'vue';
import Ranking from '../../knowledge/Ranking.vue';

function displayedText(item) {
  const b = item.brief;
  if (!b) return item.content;
  return [b.summary, ...b.columns, ...b.rows.flat(), ...b.policies.flatMap(p =>
    [p.title, p.region, p.date, p.detail]), ...b.actions, ...b.risks].join('\n');
}

export default function AnswerSources({ item }) {
  const host = useRef(null);
  useEffect(() => {
    const cited = new Set(Array.from(expandCitations(displayedText(item)).matchAll(/\[(\d+)\]/g), m => Number(m[1])));
    const items = item.refs.map(row => ({
      ...row, cited: cited.has(row.index), id: row.index, origins: [row.source || '未知渠道'],
      url: /^https?:\/\//i.test(row.url) ? row.url : null,
      votes: row.votes ?? null, ranking: row.ranking ?? { relevance: 0, total: 0 }
    }));
    const app = createApp(Ranking, { items, inlineSources: true });
    app.mount(host.current);
    return () => app.unmount();
  }, [item]);
  return <section className="lb-section"><h3>本轮来源</h3><div ref={host}/></section>;
}
