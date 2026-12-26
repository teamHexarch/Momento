// Date and time pickers in Momento's own style.
// The browser's pop-up calendar and time list can't be styled, so every <input type="date">, "time" and
// "datetime-local" on the page (including ones added later, like the Create album and event forms) opens
// this picker instead. The input itself stays: it shows the value and holds it in the usual format
// (2026-11-21, 19:00, 2026-11-21T19:00), so forms read it exactly as before. Choosing sends the usual
// input and change events.
(() => {
  const TYPES = ['date', 'time', 'datetime-local'];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDate = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; };
  const parseTime = (s) => { const m = /(\d{2}):(\d{2})/.exec(s || ''); return m ? { h: +m[1], m: +m[2] } : null; };
  const SVG = (d, size = 18) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

  const css = `
    /* The field keeps its look; the browser's own picker button gives way to a small icon */
    input.mp-on { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; cursor: pointer; caret-color: transparent; padding-right: 2.6rem !important; background-repeat: no-repeat !important; background-position: right .95rem center !important; background-size: 17px !important; }
    input.mp-on::-webkit-calendar-picker-indicator { display: none; }
    /* Empty with a placeholder: the calendar icon stays, so it still reads as a date field */
    input.mp-on.mp-empty { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%235C596B' stroke-width='2' stroke-linecap='round'%3E%3Crect x='3.5' y='5' width='17' height='15.5' rx='3'/%3E%3Cpath d='M3.5 10h17M8 3v4M16 3v4'/%3E%3C/svg%3E"); }
    :root[data-theme="dark"] input.mp-on.mp-empty { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23C9C4D8' stroke-width='2' stroke-linecap='round'%3E%3Crect x='3.5' y='5' width='17' height='15.5' rx='3'/%3E%3Cpath d='M3.5 10h17M8 3v4M16 3v4'/%3E%3C/svg%3E"); }
    /* iPhone and iPad (Safari) draw date and time fields their own way: a minimum width that ignores the form
       (so the field ran past the card's edge, taking the icon with it), the value centred, and their own grey
       box instead of the glass well. Plain fields instead: as wide as their column, the value on the left */
    input.mp-on { -webkit-appearance: none; appearance: none; min-width: 0; max-width: 100%; box-sizing: border-box; text-align: left; }
    input.mp-on::-webkit-date-and-time-value { min-height: 1.4em; margin: 0; text-align: left; }
    input.mp-on::-webkit-datetime-edit { padding: 0; }
    input.mp-on[data-mp-kind="date"], input.mp-on[data-mp-kind="datetime-local"] { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%235C596B' stroke-width='2' stroke-linecap='round'%3E%3Crect x='3.5' y='5' width='17' height='15.5' rx='3'/%3E%3Cpath d='M3.5 10h17M8 3v4M16 3v4'/%3E%3C/svg%3E"); }
    input.mp-on[data-mp-kind="time"] { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%235C596B' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='12' cy='12' r='8.5'/%3E%3Cpath d='M12 7.5V12l3 2'/%3E%3C/svg%3E"); }
    :root[data-theme="dark"] input.mp-on[data-mp-kind="date"], :root[data-theme="dark"] input.mp-on[data-mp-kind="datetime-local"] { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23C9C4D8' stroke-width='2' stroke-linecap='round'%3E%3Crect x='3.5' y='5' width='17' height='15.5' rx='3'/%3E%3Cpath d='M3.5 10h17M8 3v4M16 3v4'/%3E%3C/svg%3E"); }
    :root[data-theme="dark"] input.mp-on[data-mp-kind="time"] { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23C9C4D8' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='12' cy='12' r='8.5'/%3E%3Cpath d='M12 7.5V12l3 2'/%3E%3C/svg%3E"); }

    .mp {
      position: fixed; inset: auto; margin: 0; z-index: 2147483000; box-sizing: border-box; max-width: calc(100vw - 16px); padding: .7rem; overflow: visible;
      color: var(--dusk, #14332E); font-family: var(--font-main, system-ui, sans-serif);
    }   /* the pane (fill, rim, radius, shadow) is the GlassPopover in assets/glass.css: no blur, it often opens over a dialog */
    .mp[hidden] { display: none; }
    .mp-body { display: flex; gap: .7rem; align-items: stretch; }
    .mp-cal { width: 17.5rem; max-width: 100%; }
    .mp-head { display: flex; align-items: center; justify-content: space-between; gap: .4rem; padding: .1rem .1rem .5rem; }
    .mp-title { font-size: .98rem; font-weight: 700; letter-spacing: -.01em; }
    .mp-nav { display: flex; gap: .2rem; }
    .mp-btn {
      display: grid; place-items: center; min-width: 2.4rem; height: 2.4rem; padding: 0; border: none; border-radius: 50%; background: none; color: inherit;
      font: 600 .9rem var(--font-main, system-ui, sans-serif); font-variant-numeric: tabular-nums; cursor: pointer; transition: transform .25s cubic-bezier(.34, 1.56, .64, 1);
      -webkit-tap-highlight-color: transparent;
    }
    .mp-btn:active { transform: scale(.92); }
    .mp-btn:focus-visible { outline: 2px solid var(--focus-ring, #14332E); outline-offset: 1px; }
    .mp-btn:disabled { opacity: .3; cursor: default; background: none; transform: none; }
    .mp-week, .mp-days { display: grid; grid-template-columns: repeat(7, 1fr); gap: .1rem; }
    /* A birth date: the year first, then the month, then the day; the title goes back to the years */
    .mp-title.mp-btn { display: inline-flex; align-items: center; gap: .3rem; min-width: 0; height: 2.4rem; margin-inline-start: -.5rem; padding: 0 .7rem; border-radius: 100px; font-size: .98rem; font-weight: 700; }
    .mp-pick { display: grid; grid-template-columns: repeat(4, 1fr); grid-auto-rows: 1fr; gap: .25rem; height: 16.6rem; }
    .mp-pick.is-months { grid-template-columns: repeat(3, 1fr); }
    .mp-pick .mp-btn { width: 100%; min-width: 0; height: 100%; border-radius: 14px; font-size: .95rem; }
    .mp-week span { display: grid; place-items: center; height: 1.9rem; color: var(--slate, #2F4F48); font-size: .74rem; font-weight: 650; }
    .mp-days .mp-btn { width: 100%; height: 2.35rem; border-radius: 12px; }
    .mp-days .is-out { color: var(--stone, #8E9896); }
    /* Today stands out (a tinted ring) until another day is chosen */
    .mp-days .is-today { box-shadow: inset 0 0 0 2px rgba(20, 40, 50, .4); background: rgba(20, 40, 50, .05); font-weight: 800; }
    /* The chosen day or time: deep smoke glass, the strongest tier, so the choice is unmistakable */
    .mp-btn[aria-pressed="true"], .mp-btn[aria-selected="true"] { background: var(--gb-smoke-sheen) padding-box, var(--gb-smoke-fill) padding-box; color: var(--paper, #FBFAF3); box-shadow: var(--gb-smoke-shadow); }
    /* The time, on a clock face */
    .mp-time { display: flex; flex-direction: column; align-items: center; gap: .7rem; width: 14.2rem; }
    .mp-cal + .mp-time { padding-left: .7rem; border-left: 1px solid rgba(20, 40, 50, .1); }
    .mp-readout { display: flex; align-items: center; justify-content: center; gap: .15rem; }
    .mp-readout > b { font-size: 1.6rem; line-height: 1; padding-bottom: .2rem; }
    .mp-readout .mp-part { min-width: 3.3rem; height: 2.9rem; border-radius: 14px; font-size: 1.7rem; font-weight: 700; }
    .mp-ampm { display: flex; flex-direction: column; gap: .2rem; margin-inline-start: .6rem; }
    .mp-ampm .mp-btn { min-width: 2.9rem; height: 1.75rem; border-radius: 9px; font-size: .78rem; font-weight: 700; box-shadow: inset 0 0 0 1px rgba(20, 40, 50, .16); }
    :root[data-theme="dark"] .mp-ampm .mp-btn { box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .2); }
    .mp-dial { position: relative; flex: none; width: 13.6rem; height: 13.6rem; border-radius: 50%; touch-action: none; cursor: pointer; -webkit-user-select: none; user-select: none;
      background: rgba(20, 40, 50, .055); box-shadow: inset 0 0 0 1px rgba(20, 40, 50, .1), inset 0 2px 10px rgba(20, 40, 50, .07); }
    .mp-dial:focus-visible { outline: 2px solid var(--focus-ring, #14332E); outline-offset: 2px; }
    .mp-dial::after { content: ""; position: absolute; left: 50%; top: 50%; width: 8px; height: 8px; margin: -4px; border-radius: 50%; background: currentColor; }
    .mp-num { position: absolute; left: calc(50% + var(--sx) * 5.3rem); top: calc(50% + var(--sy) * 5.3rem); translate: -50% -50%; z-index: 1; display: grid; place-items: center; width: 2.3rem; height: 2.3rem; font-size: .93rem; font-weight: 600; font-variant-numeric: tabular-nums; pointer-events: none; }
    .mp-num.is-on { font-weight: 800; }
    .mp-hand { position: absolute; left: calc(50% - 1px); bottom: 50%; width: 2px; height: 5.3rem; transform-origin: 50% 100%; background: rgba(20, 40, 50, .4); transition: rotate .18s cubic-bezier(.22, 1, .36, 1); pointer-events: none; }
    .mp-hand[hidden] { display: none; }
    .mp-hand::after { content: ""; position: absolute; left: calc(1px - 1.2rem); top: -1.2rem; width: 2.4rem; height: 2.4rem; border-radius: 50%;
      background: linear-gradient(180deg, #fff, rgba(255, 255, 255, .7)); box-shadow: inset 0 1px 1px #fff, inset 0 0 0 1px rgba(20, 40, 50, .22), 0 6px 14px -8px rgba(20, 40, 50, .5); }
    :root[data-theme="dark"] .mp-dial { background: rgba(255, 255, 255, .055); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .12); }
    :root[data-theme="dark"] .mp-hand { background: rgba(255, 255, 255, .45); }
    :root[data-theme="dark"] .mp-hand::after { background: linear-gradient(180deg, rgba(255, 255, 255, .34), rgba(255, 255, 255, .14)); box-shadow: inset 0 1px 1px rgba(255, 255, 255, .55), inset 0 0 0 1px rgba(255, 255, 255, .28); }
    @media (prefers-reduced-motion: reduce) { .mp-hand { transition: none; } }
    .mp-foot { display: flex; justify-content: space-between; gap: .5rem; margin-top: .6rem; padding-top: .55rem; border-top: 1px solid rgba(20, 51, 46, .08); }
    .mp-foot .mp-btn { height: 2.3rem; padding: 0 .9rem; border-radius: 100px; font-size: .86rem; font-weight: 650; }
    .mp-foot span { flex: 1; }
    :root[data-theme="dark"] .mp { color: #F3F7F2; }
    :root[data-theme="dark"] .mp-week span { color: #A8B3B1; }
    :root[data-theme="dark"] .mp-days .is-out { color: #7D8B88; }
    :root[data-theme="dark"] .mp-days .is-today { box-shadow: inset 0 0 0 2px rgba(200, 225, 220, .8); background: rgba(200, 225, 220, .14); }
    :root[data-theme="dark"] .mp-cal + .mp-time { border-left-color: rgba(255, 255, 255, .1); }
    :root[data-theme="dark"] .mp-foot { border-top-color: rgba(255, 255, 255, .08); }
    /* Phones: bigger targets, and date over time when both are asked for */
    @media (pointer: coarse) { .mp-days .mp-btn { height: 2.6rem; } .mp-ampm .mp-btn { height: 2rem; } .mp-pick { height: 18.1rem; } }
    /* Not enough room above or below the field: tighter rows, and no week that is all another month, so Today and Done stay in sight */
    .mp.is-short { padding-block: .45rem; }
    .mp.is-short .mp-head { padding-block: 0 .15rem; }
    .mp.is-short .mp-week span { height: 1.5rem; }
    .mp.is-short .mp-days .mp-btn { height: 2rem; }
    .mp.is-short .mp-days .is-tail { display: none; }
    .mp.is-short .mp-pick { height: 11.6rem; }
    .mp.is-short .mp-foot { margin-top: .3rem; padding-top: .35rem; }
    .mp.is-short .mp-foot .mp-btn { height: 2.2rem; }
    @media (max-width: 480px) {
      .mp-body.is-both { flex-direction: column; align-items: center; }
      .mp-body.is-both .mp-time { align-self: stretch; }
      .mp-body.is-both .mp-time { width: auto; padding: .7rem 0 0; border-left: none; border-top: 1px solid rgba(20, 40, 50, .1); }
      .mp-cal { width: min(17.5rem, calc(100vw - 2.4rem)); }
    }
    /* One tap sets the whole date and time */
    .mp-quick { display: flex; flex-wrap: wrap; gap: .35rem; margin: 0 0 .7rem; padding: 0 .1rem .65rem; border-bottom: 1px solid rgba(20, 51, 46, .1); }
    .mp-quick .mp-btn { height: 2.3rem; min-width: 0; padding: 0 .85rem; border-radius: 100px; font-size: .86rem; font-weight: 650; box-shadow: inset 0 0 0 1px rgba(20, 40, 50, .2); background: rgba(255, 255, 255, .7); }
    :root[data-theme="dark"] .mp-quick { border-bottom-color: rgba(255, 255, 255, .1); }
    :root[data-theme="dark"] .mp-quick .mp-btn { box-shadow: inset 0 0 0 1px rgba(160, 235, 220, .45); background: rgba(120, 225, 205, .12); }
    .mp-foot .mp-done { height: 2.6rem; padding: 0 1.4rem; font-size: .95rem; }
    /* The chosen day, hour, minutes and AM/PM: the same glass bead as the tab bars */
    :root:root .mp-btn[aria-pressed="true"], :root:root .mp-btn[aria-selected="true"] {
      background: linear-gradient(180deg, #fff, rgba(255, 255, 255, .72)) !important;
      box-shadow: inset 0 1px 1px #fff, inset 0 0 0 1px rgba(20, 40, 50, .24), 0 6px 14px -8px rgba(20, 40, 50, .45) !important; color: #10252b;
    }
    :root[data-theme="dark"]:root .mp-btn[aria-pressed="true"], :root[data-theme="dark"]:root .mp-btn[aria-selected="true"] {
      background: linear-gradient(180deg, rgba(255, 255, 255, .3), rgba(255, 255, 255, .03) 48%, rgba(120, 235, 212, .18)), rgba(86, 205, 184, .34) !important;
      box-shadow: inset 0 1px 1px rgba(255, 255, 255, .55), inset 0 0 0 1px rgba(160, 245, 226, .5) !important; color: #fff;
    }
    @media (prefers-reduced-motion: reduce) { .mp-btn { transition: none; } }
  `;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.append(style);

  const valueDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  // 2026-11-25 → "Wed 25 Nov 2026"; 19:00 → "7:00 pm"; 2026-11-25T19:00 → "Wed 25 Nov 2026, 7:00 pm"
  function fmtValue(kind, v, birth) {
    if (!v) return '';
    if (birth && parseDate(v)) return parseDate(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const d = kind === 'time' ? null : parseDate(v);
    const t = kind === 'date' ? null : parseTime(kind === 'time' ? v : v.split('T')[1]);
    const day = d ? d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '';
    const time = t ? new Date(2000, 0, 1, t.h, t.m).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }) : '';
    return [day, time].filter(Boolean).join(', ') || v;
  }
  let cur = null;   // { input, el, kind, view, date, time }

  function emit(input, v) {
    input.value = v;   // (through the field's own setter, which also swaps the placeholder in and out)
    const was = input.type;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    // A page built by React (Create album) has it put type="date" back on the field after every change event it hears,
    // which made the field a native date box again and lost the words it showed: the field is put back as it was
    if (input.type !== was) { input.type = was; input.readOnly = true; input.value = input.value; }
  }
  const dayOk = (input, d) => {
    const min = parseDate(input.min), max = parseDate(input.max);
    return !(min && d < min) && !(max && d > max);
  };

  // ---- Building the picker ----
  function build() {
    const { input, kind } = cur;
    const el = cur.el;
    const body = document.createElement('div');
    body.className = 'mp-body' + (kind === 'datetime-local' ? ' is-both' : '');
    if (kind !== 'time') body.append(calendar());
    if (kind !== 'date') body.append(clock());
    const quick = quickPicks();
    const foot = document.createElement('div');
    foot.className = 'mp-foot';
    const btn = (label, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'mp-btn ' + cls; b.textContent = label; b.addEventListener('click', fn); return b; };
    if (!input.required && input.value) foot.append(btn('Clear', 'mp-clear', () => { emit(input, ''); close(true); }));
    if (kind !== 'time' && !cur.birth) foot.append(btn('Today', 'mp-today', () => { const t = new Date(); cur.view = new Date(t.getFullYear(), t.getMonth(), 1); pickDay(t, true); }));
    foot.append(document.createElement('span'));
    foot.append(btn('Done', 'mp-done', () => close(true)));
    el.replaceChildren(...(quick ? [quick] : []), body, foot);
  }

  // ---- A birth date: years, then months ----
  // Twenty years at a time (1990 to 2009 first), then the twelve months. What lies wholly after today (or before 1900) can't be chosen
  const YEARS = 20;
  const monthName = (m) => new Date(2000, m, 1).toLocaleDateString('en-GB', { month: 'short' });   // (in the site's language: assets/i18n.js)
  const spanOk = (input, from, to) => { const min = parseDate(input.min), max = parseDate(input.max); return !(min && to < min) && !(max && from > max); };
  const yearOk = (y) => spanOk(cur.input, new Date(y, 0, 1), new Date(y, 11, 31));
  const monthOk = (y, m) => spanOk(cur.input, new Date(y, m, 1), new Date(y, m + 1, 0));
  const arrows = (names) => `<span class="mp-nav">
      <button class="mp-btn" type="button" data-step="-1" aria-label="${names[0]}">${SVG('<path d="M15 6l-6 6 6 6"/>')}</button>
      <button class="mp-btn" type="button" data-step="1" aria-label="${names[1]}">${SVG('<path d="M9 6l6 6-6 6"/>')}</button></span>`;
  function toYears() { cur.page = cur.view.getFullYear() - (((cur.view.getFullYear() - 1990) % YEARS) + YEARS) % YEARS; cur.pane = 'years'; rebuild('.mp-pick [tabindex="0"]'); }
  // the title as a way back: a small arrow says it can be pressed
  function toYearsFrom(title) { title.insertAdjacentHTML('beforeend', SVG('<path d="M6 9l6 6 6-6"/>', 15)); title.addEventListener('click', toYears); }
  function pickPane() {
    const years = cur.pane === 'years', year = cur.view.getFullYear();
    const box = document.createElement('div');
    box.className = 'mp-cal';
    box.innerHTML = `<div class="mp-head">${years ? '<span class="mp-title" aria-live="polite"></span>' : '<button class="mp-title mp-btn" type="button"></button>'}${arrows(years ? ['Earlier years', 'Later years'] : ['Previous year', 'Next year'])}</div>
      <div class="mp-pick${years ? '' : ' is-months'}" role="group" aria-label="${years ? 'Choose a year' : 'Choose a month'}"></div>`;
    const title = box.querySelector('.mp-title'), grid = box.querySelector('.mp-pick');
    title.textContent = years ? 'Choose a year' : year;
    if (!years) toYearsFrom(title);
    const size = years ? YEARS : 12, first = years ? cur.page : 0, ok = (n) => (years ? yearOk(n) : monthOk(year, n));
    const on = cur.date ? (years ? cur.date.getFullYear() : cur.date.getFullYear() === year ? cur.date.getMonth() : -1) : -1;
    const choose = (n) => { cur.view = new Date(years ? n : year, years ? 0 : n, 1); cur.pane = years ? 'months' : 'days'; cur.focusDay = null; rebuild(years ? '.mp-pick [tabindex="0"]' : '.mp-days [tabindex="0"]'); };
    for (let n = first; n < first + size; n++) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'mp-btn'; b.dataset.n = n; b.tabIndex = -1;
      b.textContent = years ? n : monthName(n);
      b.disabled = !ok(n);
      b.setAttribute('aria-pressed', n === on);
      b.addEventListener('click', () => choose(n));
      grid.append(b);
    }
    const start = grid.querySelector(`[data-n="${cur.focusN}"]:not(:disabled)`) || grid.querySelector('[aria-pressed="true"]') || grid.querySelector('.mp-btn:not(:disabled)');
    cur.focusN = null;
    if (start) start.tabIndex = 0;
    const turn = (by) => { if (years) cur.page += by * YEARS; else cur.view = new Date(year + by, 0, 1); };
    box.querySelectorAll('[data-step]').forEach((b) => {
      const by = +b.dataset.step;
      b.disabled = years ? !(by < 0 ? yearOk(first - 1) : yearOk(first + size)) : !yearOk(year + by);
      b.addEventListener('click', () => { turn(by); rebuild(`[data-step="${by}"]:not(:disabled), .mp-pick [tabindex="0"]`); });
    });
    grid.addEventListener('keydown', (e) => {
      const at = e.target.closest('[data-n]'), row = years ? 4 : 3;
      const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -row, ArrowDown: row }[e.key];
      if (!at || !move) return;
      e.preventDefault();
      const n = +at.dataset.n + move;
      if (years ? !yearOk(n) : !monthOk(year, n)) return;
      if (n < first || n >= first + size) { cur.focusN = years ? n : (n + 12) % 12; turn(n < first ? -1 : 1); rebuild('.mp-pick [tabindex="0"]'); return; }
      at.tabIndex = -1;
      const to = grid.querySelector(`[data-n="${n}"]`); to.tabIndex = 0; to.focus();
    });
    return box;
  }

  function calendar() {
    if (cur.birth && cur.pane !== 'days') return pickPane();
    const { input } = cur;
    const box = document.createElement('div');
    box.className = 'mp-cal';
    const view = cur.view;
    const title = view.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    box.innerHTML = `<div class="mp-head">${cur.birth ? '<button class="mp-title mp-btn" type="button"></button>' : '<span class="mp-title" aria-live="polite"></span>'}<span class="mp-nav">
      <button class="mp-btn" type="button" data-step="-1" aria-label="Previous month">${SVG('<path d="M15 6l-6 6 6 6"/>')}</button>
      <button class="mp-btn" type="button" data-step="1" aria-label="Next month">${SVG('<path d="M9 6l6 6-6 6"/>')}</button></span></div>
      <div class="mp-week" aria-hidden="true">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="mp-days" role="grid" aria-label="${title}"></div>`;
    box.querySelector('.mp-title').textContent = title;
    if (cur.birth) toYearsFrom(box.querySelector('.mp-title'));
    box.querySelectorAll('[data-step]').forEach((b) => {
      if (cur.birth) b.disabled = !monthOk(view.getFullYear(), view.getMonth() + +b.dataset.step);
      b.addEventListener('click', () => { cur.view = new Date(view.getFullYear(), view.getMonth() + +b.dataset.step, 1); rebuild('[data-step="' + b.dataset.step + '"]'); });
    });
    const grid = box.querySelector('.mp-days');
    const first = new Date(view.getFullYear(), view.getMonth(), 1);
    const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
    const today = iso(new Date()), chosen = cur.date ? iso(cur.date) : '';
    let tail = false;   // from here on every week is all next month
    for (let i = 0; i < 42; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      if (i && i % 7 === 0 && d.getMonth() !== view.getMonth()) tail = true;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'mp-btn';
      b.textContent = d.getDate();
      b.dataset.day = iso(d);
      if (d.getMonth() !== view.getMonth()) b.classList.add('is-out');
      if (tail) b.classList.add('is-tail');
      if (b.dataset.day === today) b.classList.add('is-today');
      b.setAttribute('aria-pressed', b.dataset.day === chosen);
      b.setAttribute('aria-label', d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
      b.disabled = !dayOk(input, d);
      b.tabIndex = -1;
      b.addEventListener('click', () => pickDay(d, false));
      grid.append(b);
    }
    // One day in the grid takes Tab; the arrow keys move around it
    const focusDay = grid.querySelector('[aria-pressed="true"]') || grid.querySelector(`[data-day="${today}"]:not(.is-out)`) || grid.querySelector('.mp-btn:not(.is-out):not(:disabled)');
    if (focusDay) focusDay.tabIndex = 0;
    grid.addEventListener('keydown', (e) => {
      const at = e.target.closest('[data-day]');
      if (!at) return;
      const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      let d = parseDate(at.dataset.day);
      if (e.key in moves) d.setDate(d.getDate() + moves[e.key]);
      else if (e.key === 'PageUp' || e.key === 'PageDown') d.setMonth(d.getMonth() + (e.key === 'PageUp' ? -1 : 1));
      else return;
      e.preventDefault();
      if (cur.birth && !dayOk(input, d)) return;
      cur.focusDay = iso(d);
      if (d.getMonth() !== view.getMonth() || d.getFullYear() !== view.getFullYear()) { cur.view = new Date(d.getFullYear(), d.getMonth(), 1); rebuild(); }
      else { grid.querySelectorAll('[data-day]').forEach((x) => { x.tabIndex = x.dataset.day === cur.focusDay ? 0 : -1; }); grid.querySelector(`[data-day="${cur.focusDay}"]`)?.focus(); }
    });
    return box;
  }

  // ---- Quick picks: the usual answers for an event's start and end, one tap each ----
  const round5 = (d) => { const r = new Date(d); r.setSeconds(0, 0); r.setMinutes(Math.ceil(r.getMinutes() / 5) * 5); return r; };
  const atTime = (days, h, m) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m || 0, 0, 0); return d; };
  const startOf = (input) => { const v = input.form?.querySelector('[name="evStart"]')?.value; return v && parseDate(v.split('T')[0]) ? new Date(v) : null; };
  function quickPicks() {
    const { input, kind } = cur;
    if (kind !== 'datetime-local' || !/^ev(Start|End)$/.test(input.name || '')) return null;
    const now = new Date(), list = [];
    if (input.name === 'evStart') {
      list.push(['In 1 hour', round5(new Date(+now + 3600e3))]);
      if (now.getHours() < 18) list.push(['This evening, 7 pm', atTime(0, 19)]);
      list.push(['Tomorrow, 7 pm', atTime(1, 19)]);
      const toSat = (6 - now.getDay() + 7) % 7 || 7;
      list.push(['Saturday, 2 pm', atTime(toSat, 14)]);
    } else {
      const s = startOf(input) || round5(new Date(+now + 3600e3));
      for (const h of [1, 2, 3, 4, 6]) list.push(['+' + h + (h === 1 ? ' hour' : ' hours'), new Date(+s + h * 3600e3)]);
    }
    const box = document.createElement('div');
    box.className = 'mp-quick'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Quick choices');
    for (const [label, when] of list) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'mp-btn'; b.textContent = label;
      b.addEventListener('click', () => { cur.date = new Date(when.getFullYear(), when.getMonth(), when.getDate()); cur.time = { h: when.getHours(), m: when.getMinutes() }; write(); close(true); });
      box.append(b);
    }
    return box;
  }

  // The time on a clock face: the hour first, then the minutes (the two numbers on top go back and forth between them)
  function clock() {
    const step = Math.max(1, Math.round((+cur.input.step || 300) / 60));
    cur.mode = cur.mode || 'h';
    const box = document.createElement('div');
    box.className = 'mp-time';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Time');
    box.innerHTML = `<div class="mp-readout">
        <button type="button" class="mp-btn mp-part" data-part="h" aria-label="Hour"></button><b aria-hidden="true">:</b><button type="button" class="mp-btn mp-part" data-part="m" aria-label="Minutes"></button>
        <span class="mp-ampm" role="group" aria-label="AM or PM"><button type="button" class="mp-btn" data-pm="0">AM</button><button type="button" class="mp-btn" data-pm="1">PM</button></span>
      </div>
      <div class="mp-dial" role="slider" tabindex="0"><i class="mp-hand" aria-hidden="true"></i></div>`;
    const dial = box.querySelector('.mp-dial'), hand = box.querySelector('.mp-hand');
    const parts = [...box.querySelectorAll('[data-part]')], ampm = [...box.querySelectorAll('[data-pm]')];
    const nums = Array.from({ length: 12 }, (_, i) => {
      const n = document.createElement('span');
      n.className = 'mp-num'; n.setAttribute('aria-hidden', 'true');
      n.style.setProperty('--sx', Math.sin(i * Math.PI / 6).toFixed(4));
      n.style.setProperty('--sy', (-Math.cos(i * Math.PI / 6)).toFixed(4));
      dial.append(n);
      return n;
    });
    const h12 = (t) => ((t.h + 11) % 12) + 1;
    let angle = null;
    function paint() {
      const t = cur.time, hours = cur.mode === 'h';
      parts[0].textContent = t ? h12(t) : '--';
      parts[1].textContent = t ? pad(t.m) : '--';
      parts.forEach((b) => b.setAttribute('aria-pressed', b.dataset.part === cur.mode));
      ampm.forEach((b) => b.setAttribute('aria-pressed', !!t && (t.h >= 12) === (b.dataset.pm === '1')));
      const value = t ? (hours ? h12(t) : t.m) : null;
      nums.forEach((n, i) => { const v = hours ? i || 12 : i * 5; n.textContent = hours ? v : pad(v); n.classList.toggle('is-on', v === value); });
      hand.hidden = value == null;
      if (value != null) {
        // (the short way round: from 11 to 12 the hand moves on, it doesn't swing back through the whole face)
        const to = hours ? (value % 12) * 30 : value * 6;
        angle = angle == null ? to : angle + ((to - angle) % 360 + 540) % 360 - 180;
        hand.style.rotate = angle + 'deg';
      }
      dial.setAttribute('aria-label', hours ? 'Hour' : 'Minutes');
      dial.setAttribute('aria-valuemin', hours ? 1 : 0);
      dial.setAttribute('aria-valuemax', hours ? 12 : 59);
      dial.setAttribute('aria-valuenow', value ?? (hours ? 12 : 0));
      dial.setAttribute('aria-valuetext', value == null ? '--' : hours ? String(value) : pad(value));
    }
    // v: the hour (1 to 12) or the minutes, whichever the face is showing
    function set(v) {
      const base = cur.time || defaultTime();
      cur.time = cur.mode === 'h' ? { h: (v % 12) + (base.h >= 12 ? 12 : 0), m: base.m } : { h: base.h, m: v };
      paint();
    }
    function commit() {
      const had = cur.date;
      write();
      // (a time chosen before a day means today: the calendar shows it)
      if (cur.kind === 'datetime-local' && !had) rebuild('.mp-dial');
      else paint();
    }
    const under = (e) => {
      const r = dial.getBoundingClientRect();
      const deg = (Math.atan2(e.clientX - r.x - r.width / 2, -(e.clientY - r.y - r.height / 2)) * 180 / Math.PI + 360) % 360;
      return cur.mode === 'h' ? Math.round(deg / 30) % 12 || 12 : (Math.round(deg / 6 / step) * step) % 60;
    };
    let held = false;
    dial.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); held = true; try { dial.setPointerCapture(e.pointerId); } catch (err) {} set(under(e)); });
    dial.addEventListener('pointermove', (e) => { if (held) set(under(e)); });
    dial.addEventListener('pointercancel', () => { held = false; });
    dial.addEventListener('pointerup', () => {
      if (!held) return;
      held = false;
      if (cur.mode === 'h') cur.mode = 'm';
      commit();
    });
    dial.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cur.mode = cur.mode === 'h' ? 'm' : 'h'; paint(); return; }
      const move = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
      if (!move) return;
      e.preventDefault();
      const t = cur.time || defaultTime();
      if (cur.mode === 'h') set((h12(t) - 1 + move + 12) % 12 + 1);
      else set((t.m - (t.m % step) + move * step + 60) % 60);
      commit();
    });
    parts.forEach((b) => b.addEventListener('click', () => { cur.mode = b.dataset.part; paint(); }));
    ampm.forEach((b) => b.addEventListener('click', () => {
      const base = cur.time || defaultTime();
      cur.time = { h: (base.h % 12) + (b.dataset.pm === '1' ? 12 : 0), m: base.m };
      commit();
    }));
    paint();
    return box;
  }
  function defaultTime() { const n = new Date(); return { h: Math.min(23, n.getHours() + 1), m: 0 }; }

  // ---- Choosing ----
  function write() {
    const { input, kind, date, time } = cur;
    if (kind === 'date') emit(input, date ? iso(date) : '');
    else if (kind === 'time') emit(input, time ? `${pad(time.h)}:${pad(time.m)}` : '');
    else if (date || time) {
      const d = date || new Date(), t = time || { h: 12, m: 0 };
      cur.date = d; cur.time = t;
      emit(input, `${iso(d)}T${pad(t.h)}:${pad(t.m)}`);
      // Setting the start fills in the end three hours later (when it is empty or would come before the start)
      if (input.name === 'evStart') {
        const end = input.form?.querySelector('[name="evEnd"]');
        const begin = new Date(d.getFullYear(), d.getMonth(), d.getDate(), t.h, t.m);
        if (end && (!end.value || new Date(end.value) <= begin)) {
          const e = new Date(+begin + 3 * 3600e3);
          emit(end, `${iso(e)}T${pad(e.getHours())}:${pad(e.getMinutes())}`);
        }
      }
    }
  }
  function pickDay(d, fromToday) {
    if (!dayOk(cur.input, d)) return;
    cur.date = d;
    cur.view = new Date(d.getFullYear(), d.getMonth(), 1);
    cur.focusDay = iso(d);
    write();
    // A date on its own is done once picked; with a time, it stays open for the time
    if (cur.kind === 'date' && !fromToday) { close(true); return; }
    rebuild();
  }
  function rebuild(focusSel) {
    build();
    if (focusSel) cur.el.querySelector(focusSel)?.focus({ preventScroll: true });
    else if (cur.focusDay) cur.el.querySelector(`[data-day="${cur.focusDay}"]`)?.focus({ preventScroll: true });
    place();
  }

  // ---- Opening, placing and closing ----
  function open(input) {
    if (cur?.input === input) return;
    close(false);
    const kind = input.dataset.mpKind || input.type;
    const v = input.value, birth = 'mpBirth' in input.dataset;
    if (birth) input.max = iso(new Date());   // (read as it opens, so a page left open overnight is right too)
    const date = kind === 'time' ? null : parseDate(v);
    const time = kind === 'date' ? null : parseTime(kind === 'time' ? v : v.split('T')[1]);
    const base = date || parseDate(input.min) && new Date() < parseDate(input.min) && parseDate(input.min) || new Date();
    const el = document.createElement('div');
    el.className = 'mp';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', kind === 'time' ? 'Choose a time' : birth ? 'Choose your date of birth' : kind === 'date' ? 'Choose a date' : 'Choose a date and time');
    // Inside an open dialog it has to live in that dialog, or the dialog makes it unclickable
    (input.closest('dialog[open]') || document.body).append(el);
    if (el.showPopover) { el.setAttribute('popover', 'manual'); try { el.showPopover(); } catch (e) {} }
    cur = { input, el, kind, date, time, view: new Date(base.getFullYear(), base.getMonth(), 1), focusDay: date ? iso(date) : null, birth, pane: birth && !date ? 'years' : 'days', page: 1990, focusN: birth && !date ? 2000 : null };
    input.setAttribute('aria-expanded', 'true');
    build();
    place();
    if (!still) el.animate([{ opacity: 0, transform: 'translateY(-6px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.22, 1, .36, 1)' });
    (el.querySelector('.mp-days [tabindex="0"], .mp-pick [tabindex="0"]') || el.querySelector('.mp-dial'))?.focus({ preventScroll: true });
  }
  function place() {
    if (!cur) return;
    const { input, el } = cur;
    el.style.maxHeight = el.style.overflowY = '';
    el.classList.remove('is-short');
    const r = input.getBoundingClientRect(), w = el.offsetWidth, gap = 8, edge = 8;
    const below = innerHeight - r.bottom - gap - edge, above = r.top - gap - edge;
    if (el.offsetHeight > Math.max(below, above)) el.classList.add('is-short');
    const full = el.offsetHeight;
    const down = below >= full || below >= above;
    // taller than the room on its side (a short window, or a zoomed page): it keeps to that room and scrolls, so it never sits over the field
    const h = Math.max(Math.min(full, down ? below : above), 140);
    if (h < full) { el.style.maxHeight = h + 'px'; el.style.overflowY = 'auto'; }
    let top = down ? r.bottom + gap : r.top - gap - h;
    top = Math.max(edge, Math.min(top, innerHeight - h - edge));
    const left = Math.max(edge, Math.min(r.left, innerWidth - w - edge));
    el.style.top = top + 'px'; el.style.left = left + 'px';
  }
  function close(focusInput) {
    if (!cur) return;
    const { input, el } = cur;
    cur = null;
    input.setAttribute('aria-expanded', 'false');
    try { el.hidePopover?.(); } catch (e) {}
    el.remove();
    if (focusInput) input.focus({ preventScroll: true });
  }

  // ---- Wiring each input ----
  function enhance(input) {
    if (input.dataset.mp || !TYPES.includes(input.type)) return;
    const kind = input.type;
    input.dataset.mp = '1';
    input.dataset.mpKind = kind;
    input.classList.add('mp-on');
    // The field becomes a plain read-only text field that shows the choice in words ("Wed 25 Nov 2026"). A real
    // date field let iPhones open Apple's own picker as well as this one, and made browsers highlight the day,
    // month and year one part at a time. .value still reads and sets the usual format (2026-11-21, 19:00,
    // 2026-11-21T19:00), so forms work exactly as before; the placeholder ("Enter a date") shows while it's empty.
    let held = valueDesc.get.call(input);
    input.type = 'text';
    input.readOnly = true;   // no keyboard, and the forms check these fields themselves
    input.inputMode = 'none';
    input.autocomplete = 'off';
    const show = () => { valueDesc.set.call(input, fmtValue(kind, held, 'mpBirth' in input.dataset)); input.classList.toggle('mp-empty', !held); };
    Object.defineProperty(input, 'value', {
      configurable: true,
      get() { return held; },
      set(v) { held = v == null ? '' : String(v); reset = false; show(); },
    });
    // A form reset puts the field back to its starting value (the value attribute) once the reset is done,
    // unless the form's own code has already set a new one by then
    let reset = false;
    input.form?.addEventListener('reset', () => {
      held = input.getAttribute('value') || ''; reset = true;
      setTimeout(() => { if (reset) { reset = false; show(); } });
    });
    show();
    // Nothing in it is ever highlighted (tabbing in or double-clicking would select the words)
    const unselect = () => { try { if (input.selectionStart !== input.selectionEnd) input.setSelectionRange(0, 0); } catch (e) {} };
    input.addEventListener('select', unselect);
    input.addEventListener('focus', () => requestAnimationFrame(unselect));
    input.setAttribute('aria-haspopup', 'dialog');
    input.setAttribute('aria-expanded', 'false');
    input.addEventListener('click', (e) => { e.preventDefault(); cur?.input === input ? close(false) : open(input); });
    input.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'F4' || e.key === 'ArrowDown') { e.preventDefault(); open(input); }
    });
  }
  const scan = (root) => {
    if (root.matches?.('input')) enhance(root);
    root.querySelectorAll?.(TYPES.map((t) => `input[type="${t}"]`).join(',')).forEach(enhance);
  };
  scan(document);
  new MutationObserver((list) => { for (const m of list) m.addedNodes.forEach((n) => { if (n.nodeType === 1) scan(n); }); })
    .observe(document.documentElement, { childList: true, subtree: true });

  // A tap outside closes it; Esc closes it first (before any dialog it sits in)
  document.addEventListener('pointerdown', (e) => { if (cur && !cur.el.contains(e.target) && e.target !== cur.input) close(false); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cur) { e.preventDefault(); e.stopPropagation(); close(true); } }, true);
  addEventListener('resize', () => place());
  document.addEventListener('scroll', (e) => { if (cur && !cur.el.contains(e.target)) place(); }, true);
  // The dialog it belongs to closing takes it too
  document.addEventListener('close', (e) => { if (cur && e.target.contains?.(cur.input)) close(false); }, true);
})();

// Album select menus: native values/events, with Momento's glass menu in every browser.
// The original select remains the source of truth for sharing, validation and form resets.
(() => {
  // With a mouse and WebGL2 the Liquid Glass picker stands in for these selects (src/components/shell/fullGlass.js)
  if (window.__fullGlass ?? (matchMedia('(hover: hover) and (pointer: fine)').matches && !!document.createElement('canvas').getContext('webgl2'))) return;
  const selector = '#mCreate .m-share select, #mCreate select[name="evLead"], #mCreate select[name="evVis"], dialog.ev-ask select[name="reason"]';
  const controls = new WeakMap();
  let current = null, sequence = 0, typed = '', typedAt = 0;
  const icon = (path) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;

  function close(focus = false) {
    if (!current) return;
    const { button, menu } = current;
    current = null;
    button.setAttribute('aria-expanded', 'false');
    button.removeAttribute('aria-activedescendant');
    try { menu.hidePopover?.(); } catch (e) {}
    menu.remove();
    if (focus && button.isConnected) button.focus({ preventScroll: true });
  }

  function place() {
    if (!current) return;
    const { button, menu } = current;
    if (!button.getClientRects().length) { close(); return; }
    const rect = button.getBoundingClientRect(), edge = 8, gap = 6;
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop || 0, bottom = top + (viewport?.height || innerHeight);
    const left = viewport?.offsetLeft || 0, right = left + (viewport?.width || innerWidth);
    menu.style.width = Math.min(rect.width, right - left - edge * 2) + 'px';
    const below = bottom - rect.bottom - gap - edge, above = rect.top - top - gap - edge;
    const down = below >= Math.min(menu.scrollHeight + 2, 288) || below >= above;
    menu.style.maxHeight = Math.max(0, Math.min(288, down ? below : above)) + 'px';
    menu.style.left = Math.max(left + edge, Math.min(rect.left, right - menu.offsetWidth - edge)) + 'px';
    menu.style.top = Math.max(top + edge, down ? rect.bottom + gap : rect.top - gap - menu.offsetHeight) + 'px';
  }

  function highlight(index) {
    if (!current) return;
    const { select, menu, button } = current;
    const option = select.options[index];
    if (!option || option.disabled || option.hidden) return;
    current.active = index;
    for (const row of menu.children) row.classList.toggle('is-active', +row.dataset.index === index);
    const row = menu.querySelector(`[data-index="${index}"]`);
    if (!row) return;
    button.setAttribute('aria-activedescendant', row.id);
    if (row.offsetTop < menu.scrollTop) menu.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > menu.scrollTop + menu.clientHeight) menu.scrollTop = row.offsetTop + row.offsetHeight - menu.clientHeight;
  }

  function choose(index) {
    if (!current) return;
    const { select, sync } = current;
    if (!select.options[index] || select.options[index].disabled || select.options[index].hidden) return;
    const changed = select.selectedIndex !== index;
    select.selectedIndex = index;
    close(true); sync();
    if (changed) {
      select.dispatchEvent(new Event('input', { bubbles: true }));
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function render() {
    const { select, menu, button } = current;
    menu.replaceChildren();
    [...select.options].forEach((option, index) => {
      if (option.hidden) return;
      const row = document.createElement('div');
      row.className = 'ms-option'; row.id = `${menu.id}-${index}`; row.dataset.index = index;
      row.setAttribute('role', 'option'); row.setAttribute('aria-selected', index === select.selectedIndex);
      if (option.disabled) row.setAttribute('aria-disabled', 'true');
      const label = document.createElement('span'); label.textContent = option.label;
      row.append(label); row.insertAdjacentHTML('beforeend', icon('m5 12 4 4L19 6'));
      menu.append(row);
    });
    place();
    const enabled = [...select.options].findIndex((option) => !option.disabled && !option.hidden);
    const active = current.active;
    highlight(active >= 0 && select.options[active] && !select.options[active].disabled ? active : enabled);
    button.setAttribute('aria-expanded', 'true');
  }

  function open(control) {
    if (control.select.disabled) return;
    close(); typed = '';
    const menu = document.createElement('div');
    menu.className = 'ms-menu'; menu.id = control.button.getAttribute('aria-controls');
    menu.setAttribute('role', 'listbox'); menu.setAttribute('aria-labelledby', control.labelId);
    (control.select.closest('dialog[open]') || document.body).append(menu);
    if (menu.showPopover) { menu.setAttribute('popover', 'manual'); menu.showPopover(); }
    current = { ...control, menu, active: control.select.selectedIndex };
    render();
    control.button.focus({ preventScroll: true });
    menu.addEventListener('pointerdown', (e) => { if (e.target.closest('.ms-option')) e.preventDefault(); });
    menu.addEventListener('click', (e) => { const row = e.target.closest('.ms-option'); if (row) choose(+row.dataset.index); });
  }

  function enhance(select) {
    if (controls.has(select)) return;
    const id = `ms-${++sequence}`, button = document.createElement('button');
    const value = document.createElement('span'); value.className = 'ms-value'; value.id = id + '-value';
    let label = select.closest('label')?.querySelector(':scope > span') || document.querySelector(`label[for="${select.id}"]`);
    if (label && !label.id) label.id = id + '-label';
    const labelId = label?.id || value.id;
    button.type = 'button'; button.className = 'ms-select';
    button.setAttribute('role', 'combobox'); button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false'); button.setAttribute('aria-controls', id + '-list');
    button.setAttribute('aria-labelledby', [...new Set([labelId, value.id])].join(' '));
    button.append(value); button.insertAdjacentHTML('beforeend', icon('m6 9 6 6 6-6'));
    select.hidden = true; select.after(button);
    const sync = () => {
      value.textContent = select.selectedOptions[0]?.label || '';
      button.disabled = select.disabled;
      if (current?.select === select) { if (select.disabled) close(); else render(); }
    };
    const control = { select, button, sync, labelId };
    controls.set(select, control);
    button.addEventListener('click', () => { if (current?.select === select) close(); else open(control); });
    button.addEventListener('keydown', (e) => {
      const isOpen = current?.select === select;
      if (e.key === 'Tab') { if (isOpen) close(); return; }
      if (e.key === 'Escape') { if (isOpen) { e.preventDefault(); e.stopPropagation(); close(true); } return; }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (isOpen) choose(current.active); else open(control);
        return;
      }
      if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
        e.preventDefault();
        if (!isOpen) open(control);
        const enabled = [...select.options].map((option, index) => !option.disabled && !option.hidden ? index : -1).filter(index => index >= 0);
        const at = enabled.indexOf(current.active);
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? enabled.length - 1 : Math.max(0, Math.min(enabled.length - 1, at + (e.key === 'ArrowDown' ? 1 : -1)));
        highlight(enabled[next]); return;
      }
      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (!isOpen) open(control);
        const now = Date.now(); typed = now - typedAt > 700 ? e.key : typed + e.key; typedAt = now;
        const match = [...select.options].findIndex(option => !option.disabled && !option.hidden && option.label.toLocaleLowerCase().startsWith(typed.toLocaleLowerCase()));
        if (match >= 0) highlight(match);
      }
    });
    select.addEventListener('change', sync); select.addEventListener('input', sync);
    select.form?.addEventListener('reset', () => { if (current?.select === select) close(); setTimeout(sync); });
    new MutationObserver(sync).observe(select, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'selected', 'label', 'value'] });
    sync();
  }

  const scan = (root) => {
    if (root.matches?.(selector)) enhance(root);
    root.querySelectorAll?.(selector).forEach(enhance);
  };
  scan(document);
  new MutationObserver((list) => { for (const m of list) m.addedNodes.forEach(node => { if (node.nodeType === 1) scan(node); }); })
    .observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener('pointerdown', (e) => { if (current && !current.button.contains(e.target) && !current.menu.contains(e.target)) close(); }, true);
  document.addEventListener('close', (e) => { if (current && e.target.contains?.(current.select)) close(); }, true);
  document.addEventListener('submit', (e) => { if (current && e.target.contains(current.select)) close(); }, true);
  document.addEventListener('scroll', (e) => { if (current && !current.menu.contains(e.target)) place(); }, true);
  window.addEventListener('resize', place);
  window.visualViewport?.addEventListener('resize', place);
  window.visualViewport?.addEventListener('scroll', place);
})();

// Phones: the on-screen keyboard. A phone's keyboard covers the bottom of the screen without making the
// page any shorter, so a window that fills the screen (Create album) went on reaching down behind it: the
// fields under the keyboard couldn't be scrolled up, and the window stayed put while the page slid under it.
// The visible part of the screen is kept in --vv-top / --vv-bottom (assets/glass.css fits open windows to it),
// and the field being typed in is brought into the middle of what's left.
(() => {
  const vv = window.visualViewport;
  if (!vv) return;
  const root = document.documentElement;
  let last = '0/0';   // what the stylesheet assumes: writing it at the start made the whole page lay itself out again (MOM-085)
  const sync = () => {
    const top = Math.max(0, vv.offsetTop), bottom = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    const key = top + '/' + bottom;
    if (key === last) return;
    last = key;
    root.style.setProperty('--vv-top', top + 'px');
    root.style.setProperty('--vv-bottom', bottom + 'px');
    root.classList.toggle('has-keyboard', bottom > 120);
  };
  vv.addEventListener('resize', sync);
  vv.addEventListener('scroll', sync);
  sync();
  const typing = (el) => el?.matches?.('input:not([type="checkbox"], [type="radio"], [type="range"], [type="file"], [type="button"], [type="submit"]), textarea, [contenteditable="true"]');
  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (!typing(el) || !el.closest('dialog[open]') || !matchMedia('(pointer: coarse)').matches) return;
    // Wait for the keyboard to finish opening, then centre the field in the space above it
    const bring = () => { if (document.activeElement === el) el.scrollIntoView({ block: 'center', behavior: 'auto' }); };
    setTimeout(bring, 320);
    vv.addEventListener('resize', bring, { once: true });
  });
})();
