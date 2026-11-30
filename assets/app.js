/* =========================================================
   יום בירושלים — לוגיקת העמוד
   כל התוכן מגיע מ־data/trip.js (נוצר מ־data/*.tsv)
   ========================================================= */
(() => {
  'use strict';

  const T = window.TRIP;
  if (!T) return;

  const $ = (sel, root = document) => root.querySelector(sel);
  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

  // פענוח polyline מקודד (Google/OSRM) למערך [lat, lon]
  const decodePolyline = (str, precision = 5) => {
    if (!str) return [];
    let index = 0;
    let lat = 0;
    let lng = 0;
    const factor = 10 ** precision;
    const out = [];
    while (index < str.length) {
      let result = 0;
      let shift = 0;
      let b;
      do { b = str.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      lat += (result & 1) ? ~(result >> 1) : (result >> 1);
      result = 0;
      shift = 0;
      do { b = str.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      lng += (result & 1) ? ~(result >> 1) : (result >> 1);
      out.push([lat / factor, lng / factor]);
    }
    return out;
  };

  const ICON = {
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z"/><circle cx="12" cy="10" r="2.6"/></svg>',
    camera: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h1.7l1.1-1.6A1.5 1.5 0 0 1 9.6 4h4.8a1.5 1.5 0 0 1 1.3.4L16.8 6h1.7A2.5 2.5 0 0 1 21 8.5v9A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5Z"/><circle cx="12" cy="13" r="3.4"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/></svg>',
  };

  const photos = T.photos || [];
  const stops = T.stops || [];
  const photoById = new Map(photos.map((p) => [p.id, p]));
  const stopById = new Map(stops.map((s) => [s.id, s]));

  const photosOf = (stopId) => photos.filter((p) => p.stop === stopId);
  const timeOf = (p) => (/^\d{6}/.test(p.id) ? `${p.id.slice(0, 2)}:${p.id.slice(2, 4)}` : '');

  /* ---------------- כותרת ---------------- */

  const heroPhoto = photoById.get(T.heroPhoto) || photos[0];
  const heroImg = $('#heroImg');
  if (heroPhoto) {
    heroImg.addEventListener('load', () => heroImg.classList.add('is-ready'), { once: true });
    heroImg.src = heroPhoto.full;
    heroImg.alt = heroPhoto.alt || '';
  }

  $('#kicker').textContent = T.kicker || '';
  $('#heroTitle').textContent = T.title || '';
  $('#heroLede').textContent = T.lede || '';
  $('#navTitle').textContent = T.title || '';
  document.title = `${T.title} — ${T.kicker}`;

  const facts = [];
  if (T.dateLabel) facts.push({ icon: ICON.cal, text: T.dateLabel });
  if (T.place) facts.push({ icon: ICON.pin, text: T.place });
  if (photos.length) facts.push({ icon: ICON.camera, text: `${photos.length} תמונות` });
  const timed = photos.map(timeOf).filter(Boolean);
  if (timed.length > 1) facts.push({ icon: ICON.clock, text: `${timed[0]}–${timed[timed.length - 1]}`, ltr: true });

  const factsUl = $('#facts');
  facts.forEach((f) => {
    const li = el('li');
    li.innerHTML = `${f.icon}<span${f.ltr ? ' dir="ltr"' : ''}>${esc(f.text)}</span>`;
    factsUl.appendChild(li);
  });

  /* ---------------- המסלול ---------------- */

  const timeline = $('#timeline');
  let stopNo = 0;

  stops.forEach((stop) => {
    const own = photosOf(stop.id);
    const isPause = stop.kind === 'pause';
    if (!isPause) stopNo += 1;
    stop.no = isPause ? null : stopNo;

    const li = el('li', `stop reveal${isPause ? ' stop--pause' : ''}`);
    li.id = `stop-${stop.id}`;

    const rail = el('div', 'stop__rail');
    rail.appendChild(el('span', 'stop__num', isPause ? ICON.clock : String(stopNo)));

    const card = el('article', 'stop__card');

    const top = el('div', 'stop__top');
    const time = el('span', 'stop__time', `${ICON.clock}<span>${esc(stop.time)}</span>`);
    top.appendChild(time);
    top.appendChild(el('h3', 'stop__title', esc(stop.title)));
    card.appendChild(top);

    card.appendChild(el('p', 'stop__text', esc(stop.text)));

    const links = el('div', 'stop__links');
    if (stop.map) {
      const a = el('a', 'stop__link', `${ICON.pin}<span>פתיחה במפות</span>`);
      a.href = stop.map;
      a.target = '_blank';
      a.rel = 'noopener';
      links.appendChild(a);
    }
    if (own.length) {
      const b = el('button', 'stop__link', `${ICON.grid}<span>כל התמונות של העצירה (${own.length})</span>`);
      b.type = 'button';
      b.addEventListener('click', () => {
        setFilter(stop.id);
        document.getElementById('gallery').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      links.appendChild(b);
    }
    if (links.children.length) card.appendChild(links);

    if (own.length) {
      const strip = el('div', 'strip');
      own.forEach((p, i) => {
        const btn = el('button', 'strip__btn');
        btn.type = 'button';
        btn.style.backgroundImage = `url("${p.lqip || p.thumb}")`;
        btn.setAttribute('aria-label', `פתיחת התמונה: ${p.caption}`);
        const img = new Image();
        img.src = p.thumb;
        img.alt = '';
        img.loading = 'lazy';
        btn.appendChild(img);
        btn.addEventListener('click', () => openLb(own, i));
        strip.appendChild(btn);
      });
      card.appendChild(strip);
    }

    li.appendChild(rail);
    li.appendChild(card);
    timeline.appendChild(li);
  });

  /* ---------------- המפה ---------------- */

  (function renderMap() {
    const frame = $('#mapFrame');
    if (!frame || !T.map || !Array.isArray(T.map.bbox)) return;

    const [west, south, east, north] = T.map.bbox;
    const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI / 180) / 2));
    const yN = merc(north);
    const yS = merc(south);
    const project = (lat, lon) => ({
      x: (lon - west) / (east - west),
      y: (yN - merc(lat)) / (yN - yS),
    });

    const pinned = stops.filter((s) => typeof s.lat === 'number' && typeof s.lon === 'number');
    if (!pinned.length) return;

    const W = T.map.width;
    const H = T.map.height;

    const svg = $('#mapRoute');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

    const pathOf = (pts) => pts.map(([lat, lon], i) => {
      const p = project(lat, lon);
      return `${i ? 'L' : 'M'}${(p.x * W).toFixed(1)} ${(p.y * H).toFixed(1)}`;
    }).join(' ');

    // מסלול ההליכה האמיתי (מקודד polyline מפורט מ־OSRM), ואם אין — קו ישר בין העצירות
    const walk = decodePolyline(T.route || '', 5);
    const route = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    route.setAttribute('d', walk.length > 1
      ? pathOf(walk)
      : pathOf(pinned.map((s) => [s.lat, s.lon])));
    route.setAttribute('class', walk.length > 1 ? 'map__walk' : 'map__line');
    svg.appendChild(route);

    const legend = $('#mapLegend');
    pinned.forEach((s) => {
      const p = project(s.lat, s.lon);

      const pin = el('a', `map__pin${s.approx ? ' map__pin--approx' : ''}`, String(s.no));
      pin.href = `#stop-${s.id}`;
      pin.style.left = `${(p.x * 100).toFixed(2)}%`;
      pin.style.top = `${(p.y * 100).toFixed(2)}%`;
      pin.title = s.title;
      pin.setAttribute('aria-label', `עצירה ${s.no}: ${s.title}`);
      frame.appendChild(pin);

      const li = el('li');
      li.innerHTML = `<a href="#stop-${esc(s.id)}"><span class="n${s.approx ? ' n--approx' : ''}">${s.no}</span>`
        + `<span>${esc(s.title)}</span>${s.approx ? '<span class="est">משוער</span>' : ''}</a>`;
      legend.appendChild(li);
    });
  })();

  /* ---------------- גלריה ---------------- */

  const grid = $('#grid');
  const chipsBox = $('#chips');
  const emptyMsg = $('#empty');
  let currentFilter = 'all';
  let visible = photos.slice();

  const chipData = [
    { id: 'all', label: 'הכל', n: photos.length },
    ...stops.filter((s) => photosOf(s.id).length).map((s) => ({ id: s.id, label: s.title, n: photosOf(s.id).length })),
  ];

  chipData.forEach((c) => {
    const b = el('button', 'chip', `${esc(c.label)}<span class="chip__n">${c.n}</span>`);
    b.type = 'button';
    b.dataset.filter = c.id;
    b.setAttribute('aria-pressed', String(c.id === currentFilter));
    b.addEventListener('click', () => setFilter(c.id));
    chipsBox.appendChild(b);
  });

  function setFilter(id) {
    currentFilter = id;
    chipsBox.querySelectorAll('.chip').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.filter === id));
    });
    renderGrid();
  }

  function renderGrid() {
    visible = currentFilter === 'all' ? photos.slice() : photos.filter((p) => p.stop === currentFilter);
    emptyMsg.hidden = visible.length > 0;
    grid.innerHTML = '';

    const frag = document.createDocumentFragment();
    visible.forEach((p, i) => {
      const fig = el('figure', `card card--${p.orient === 'p' ? 'p' : 'l'}`);
      const btn = el('button', 'card__btn');
      btn.type = 'button';
      btn.style.backgroundImage = `url("${p.lqip || p.thumb}")`;
      btn.setAttribute('aria-label', `פתיחת התמונה: ${p.caption}`);

      const img = new Image();
      img.src = p.thumb;
      img.alt = p.alt || p.caption || '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.width = p.w;
      img.height = p.h;
      img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
      btn.appendChild(img);

      const stop = stopById.get(p.stop);
      if (stop) btn.appendChild(el('span', 'card__tag', esc(stop.title)));
      if (p.caption) btn.appendChild(el('span', 'card__cap', esc(p.caption)));

      btn.addEventListener('click', () => openLb(visible, i));
      fig.appendChild(btn);
      frag.appendChild(fig);
    });
    grid.appendChild(frag);
  }

  renderGrid();

  /* ---------------- לייטבוקס ---------------- */

  const lb = $('#lb');
  const lbImg = $('#lbImg');
  const lbCap = $('#lbCaption');
  const lbStop = $('#lbStop');
  const lbCount = $('#lbCount');
  const lbPrev = $('#lbPrev');
  const lbNext = $('#lbNext');
  const lbClose = $('#lbClose');
  const lbGeo = $('#lbGeo');

  let list = [];
  let index = 0;
  let lastFocus = null;
  let closeTimer = null;

  function openLb(newList, i) {
    list = newList;
    index = i;
    lastFocus = document.activeElement;
    clearTimeout(closeTimer);
    lb.hidden = false;
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => lb.classList.add('is-open'));
    show();
    lbClose.focus({ preventScroll: true });
  }

  function show() {
    const p = list[index];
    if (!p) return;

    lbImg.classList.remove('is-ready');
    lbImg.alt = p.alt || p.caption || '';
    lbImg.onload = () => lbImg.classList.add('is-ready');
    lbImg.src = p.full;
    if (lbImg.complete) lbImg.classList.add('is-ready');

    lbCap.textContent = p.caption || '';
    const stop = stopById.get(p.stop);
    lbStop.textContent = stop ? stop.title : '';

    if (stop && typeof stop.lat === 'number' && typeof stop.lon === 'number') {
      lbGeo.hidden = false;
      lbGeo.textContent = `${stop.lat.toFixed(5)}, ${stop.lon.toFixed(5)}`;
      lbGeo.href = `https://www.google.com/maps/search/?api=1&query=${stop.lat},${stop.lon}`;
      lbGeo.title = 'פתיחה במפות';
    } else {
      lbGeo.hidden = true;
      lbGeo.removeAttribute('href');
    }

    lbCount.textContent = `${index + 1} / ${list.length}`;

    const single = list.length < 2;
    lbPrev.disabled = single;
    lbNext.disabled = single;

    [index - 1, index + 1].forEach((n) => {
      const q = list[(n + list.length) % list.length];
      if (q && !single) new Image().src = q.full;
    });
  }

  function step(dir) {
    if (list.length < 2) return;
    index = (index + dir + list.length) % list.length;
    show();
  }

  function closeLb() {
    lb.classList.remove('is-open');
    document.body.style.overflow = '';
    closeTimer = setTimeout(() => { lb.hidden = true; lbImg.removeAttribute('src'); }, 220);
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  lbClose.addEventListener('click', closeLb);
  lbPrev.addEventListener('click', () => step(-1));
  lbNext.addEventListener('click', () => step(1));

  lb.addEventListener('click', (e) => {
    if (e.target === lb || e.target.classList.contains('lb__stage')) closeLb();
  });

  document.addEventListener('keydown', (e) => {
    if (lb.hidden) return;
    if (e.key === 'Escape') { e.preventDefault(); closeLb(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); step(-1); }
    else if (e.key === 'Tab') {
      const focusables = [lbClose, lbPrev, lbNext].filter((b) => !b.disabled);
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  let touchX = null;
  lb.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', (e) => {
    if (touchX == null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(dx) < 45) return;
    step(dx < 0 ? 1 : -1);
  }, { passive: true });

  /* ---------------- פוטר ---------------- */

  $('#footerTitle').textContent = T.title;
  $('#footerDate').textContent = T.dateLabel || '';
  $('#footerCount').textContent = `${photos.length} תמונות`;
  $('#footerUpdated').textContent = `עודכן ${T.updated}`;

  /* ---------------- אנימציית חשיפה ---------------- */

  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            io.unobserve(entry.target);
          }
        });
      }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 })
    : null;

  document.querySelectorAll('.reveal').forEach((n) => {
    if (io) io.observe(n);
    else n.classList.add('is-in');
  });
})();
