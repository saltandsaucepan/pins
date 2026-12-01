// Paste the whole file into javascript_tool on each page; it detects the page and returns compact JSON.
// Pages: in.pinterest.com/saltandsaucepan/ , analytics.pinterest.com (after the date-range switch),
// in.pinterest.com/saltandsaucepan/scheduled-pins/ (scrolls to load all) , payhip.com/dashboard
await (async () => {
  const T = () => document.body.innerText;
  const num = (s) => s == null ? null : (/^\s*-\s*$/.test(s) ? null : Number(String(s).replace(/[,$\s]/g, '').replace(/k$/i, 'e3')));
  const lines = () => T().split('\n').map((l) => l.trim()).filter((l) => l && l !== ',');
  const h = location.host + location.pathname;
  if (h.includes('analytics.pinterest.com')) {
    // The page first shows a stale cached range ("-"): switch Last 7 Days -> Last 30 Days to load fresh numbers.
    const pick = async (v) => { const s = [...document.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === 'last7d'));
      if (!s) return; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, v);
      s.dispatchEvent(new Event('change', {bubbles: true})); await new Promise((r) => setTimeout(r, 5000)); };
    await pick('last7d'); await pick('last30d');
    const L = lines();
    const after = (label) => { const i = L.indexOf(label); return i < 0 ? null : num(L[i + 1]); };
    const range = L.find((l) => /^\d{1,2}\/\d{1,2}\/\d{4}\s*[-–]\s*\d{1,2}\/\d{1,2}\/\d{4}$/.test(l)) || null;
    // daily impressions from the line chart: gridlines give the scale, x step = 1 day, last point = range end
    let daily = [];
    const svg = [...document.querySelectorAll('svg')].find((s) => s.getBoundingClientRect().width > 400);
    if (svg && range) {
      const ys = [...svg.querySelectorAll('line')].map((l) => l.getAttribute('y1')).filter((y) => y !== null && y !== '').map(Number).filter((y) => !isNaN(y));
      const bottom = Math.max(...ys), top = Math.min(...ys);
      let k = L.findIndex((l, i) => i > L.indexOf('Gender') && /^\d+$/.test(l)); const ticks = [];
      while (k > 0 && /^\d+$/.test(L[k])) ticks.push(+L[k++]);
      const max = Math.max(...ticks);
      const pts = new Map();
      [...svg.querySelectorAll('path')].map((p) => p.getAttribute('d') || '').filter((d) => /^M\d/.test(d) && d.includes('L'))
        .forEach((d) => d.slice(1).split('L').forEach((xy) => { const [x, y] = xy.split(',').map(Number); pts.set(Math.round(x), y); }));
      const xs = [...pts.keys()].sort((a, b) => a - b);
      if (xs.length) {
        const step = xs.length > 1 ? (xs[xs.length - 1] - xs[0]) / Math.round((xs[xs.length - 1] - xs[0]) / 34.5) : 34.5;
        const end = range.split(/\s*[-–]\s*/)[1].split('/'); const endD = Date.UTC(+end[2], +end[0] - 1, +end[1]);
        daily = xs.map((x) => ({date: new Date(endD - Math.round((xs[xs.length - 1] - x) / step) * 864e5).toISOString().slice(0, 10),
          impressions: Math.round((bottom - pts.get(x)) / (bottom - top) * max)}));
      }
    }
    const i0 = L.indexOf('Total impressions', L.indexOf('Top Pins')), i1 = L.findIndex((l, i) => i > i0 && l === 'rows');
    const top_pins = [];
    for (let i = i0 + 1; i < (i1 < 0 ? L.length : i1); i++) {
      if (L[i] !== 'Promote' && L[i + 1] && L[i + 1].startsWith('; Opens')) { const n = L.slice(i + 2, i + 7).find((x) => /^\d+$/.test(x)); top_pins.push({pin: L[i], impressions: +n}); }
    }
    const b0 = L.indexOf('Top boards'), top_boards = [];
    for (let i = b0; i < L.length; i++) if (/^\d+ Pins?$/.test(L[i]) && /^\d+$/.test(L[i - 1])) top_boards.push({board: L[i - 2], impressions: +L[i - 1], pins: parseInt(L[i])});
    return JSON.stringify({page: 'analytics', range, impressions_30d: after('Impressions'), engagements_30d: after('Engagements'),
      outbound_clicks_30d: after('Outbound clicks'), saves_30d: after('Saves'), total_audience_30d: after('Total audience'),
      engaged_audience_30d: after('Engaged audience'), daily, top_pins: top_pins.slice(0, 10), top_boards});
  }
  if (h.includes('scheduled-pins')) {
    for (let i = 0; i < 6; i++) { window.scrollBy(0, 3000); await new Promise((r) => setTimeout(r, 700)); }
    const m = T().match(/(\d+) Pins? ‧ Only visible/);
    return JSON.stringify({page: 'scheduled', scheduled_pins: m ? +m[1] : null});
  }
  if (h.includes('pinterest.com')) {
    const t = T();
    const mv = t.match(/([\d.,]+k?) monthly views/i), fo = t.match(/([\d.,]+k?) followers?/i);
    return JSON.stringify({page: 'profile', monthly_views: mv ? num(mv[1]) : null, followers: fo ? num(fo[1]) : null});
  }
  if (h.includes('payhip.com')) {
    const L = lines(), products = [];
    L.forEach((l, i) => { const m = l.match(/^([\d,]+) views?, ([\d,]+) orders?, \$([\d,.]+) sales$/); if (m) products.push({name: L[i - 1], views: num(m[1]), orders: num(m[2]), sales_usd: num(m[3])}); });
    return JSON.stringify({page: 'payhip', products});
  }
  return JSON.stringify({page: 'unknown', h});
})()
