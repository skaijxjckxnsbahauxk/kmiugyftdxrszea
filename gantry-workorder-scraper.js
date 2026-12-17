/**
 * Gantry Offers → work order list (browser bookmarklet source)
 * =============================================================
 *
 * Scrapes the Workorder column of the Gantry "Offers" table, takes the most
 * recent LIMIT (50) offers, drops anything whose Expiry date is in the past,
 * and hands back a newline-separated list ready to paste into the Email
 * Deployment Optimizer's Work Orders box.
 *
 * Two things about that table make a naive `querySelectorAll` miss most of it:
 *
 *   1. It is virtualised on BOTH axes (React Aria). Only the rows AND columns
 *      currently on screen exist in the DOM — at 1160px wide, 4 of its 7
 *      columns and 8 of its 50 rows are present. So we sweep: scroll to the
 *      left edge and walk down, then scroll to the right edge and walk down
 *      again, accumulating whatever is rendered at each stop.
 *   2. It is paginated ("1–50 of 56"). We deliberately do NOT page: sorted
 *      newest-first, page 1 already holds the most recent offers, so nothing is
 *      clicked and the page is left exactly as it was.
 *
 * Cells are keyed `data-key="<rowKey>:<columnKey>"`, so the two passes join
 * cleanly on the row key without caring what order things rendered in.
 *
 * Whatever filters are set on the page (Approved / Gantry ready / Last 30 days)
 * apply — this reads the table as displayed, it does not call the API.
 */
(async () => {
  'use strict';

  // ── Settings ──────────────────────────────────────────────────────────────
  const LIMIT = 50;                    // take this many of the most recent offers
  const INCLUDE_UNKNOWN_EXPIRY = true; // keep rows with a blank/unparseable expiry
  const DEDUPE = false;                // true = collapse repeated work orders

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  // ── Locate the grid ───────────────────────────────────────────────────────
  // Scoped by aria-label: the filter chips above the table are a grid too.
  const grid = document.querySelector('[role="grid"][aria-label="Offers"]');
  if (!grid) {
    alert('Offers table not found.\n\nRun this on the Gantry Offers page, once the table has loaded.');
    return;
  }

  let scroller = grid;
  if (scroller.scrollHeight <= scroller.clientHeight + 1) {
    let n = grid.parentElement;
    while (n && n !== document.body) {
      if (n.scrollHeight > n.clientHeight + 1) { scroller = n; break; }
      n = n.parentElement;
    }
  }
  const startTop = scroller.scrollTop;
  const startLeft = scroller.scrollLeft;

  // ── Collection ────────────────────────────────────────────────────────────
  const columns = new Map();  // header text (lowercased) -> column key
  const rows = new Map();     // row key -> { page, order, cells: Map<colKey, text> }
  let page = 0;

  function collect() {
    for (const h of grid.querySelectorAll('[role="columnheader"][data-key]')) {
      const label = (h.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
      if (label) columns.set(label, h.getAttribute('data-key'));
    }
    for (const cell of grid.querySelectorAll('[role="gridcell"][data-key], [role="rowheader"][data-key]')) {
      const dk = cell.getAttribute('data-key') || '';
      const split = dk.lastIndexOf(':');
      if (split < 0) continue;
      const rowKey = dk.slice(0, split);
      const colKey = dk.slice(split + 1);
      let rec = rows.get(rowKey);
      if (!rec) {
        const rowEl = cell.closest('[role="row"]');
        const idx = Number(rowEl && rowEl.getAttribute('aria-rowindex')) || 0;
        rec = { page: page, order: idx, cells: new Map() };
        rows.set(rowKey, rec);
      }
      const text = (cell.textContent || '').replace(/\s+/g, ' ').trim();
      if (text) rec.cells.set(colKey, text);
    }
  }

  // Walk top to bottom at the current horizontal position.
  async function sweepDown() {
    const step = Math.max(150, Math.floor(scroller.clientHeight * 0.75));
    scroller.scrollTop = 0;
    await frame(); await sleep(110);
    collect();
    for (let guard = 0; guard < 400; guard++) {
      const before = scroller.scrollTop;
      scroller.scrollTop = before + step;
      await frame(); await sleep(90);
      collect();
      if (scroller.scrollTop <= before) break;
      if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2) {
        await sleep(110);
        collect();
        break;
      }
    }
  }

  // Left edge gets Workorder, right edge gets Expiry.
  async function sweepPage() {
    for (const left of [0, scroller.scrollWidth]) {
      scroller.scrollLeft = left;
      await frame(); await sleep(110);
      await sweepDown();
    }
  }

  // Only the page on screen is read — sorted newest-first it already holds the
  // most recent LIMIT offers, so there is no paging and nothing is clicked.
  await sweepPage();

  scroller.scrollTop = startTop;
  scroller.scrollLeft = startLeft;

  // ── Resolve the two columns we need ───────────────────────────────────────
  const columnKey = (re) => {
    for (const [label, key] of columns) if (re.test(label)) return key;
    return null;
  };
  const woKey = columnKey(/workorder/i);
  const expiryKey = columnKey(/expiry/i);

  if (!woKey) {
    alert('Could not find the Workorder column.\n\nMake sure it is enabled under the "Columns" button.');
    return;
  }
  if (!expiryKey) {
    alert('Could not find the Expiry column.\n\nEnable it under the "Columns" button — the expiry check needs it.');
    return;
  }

  // ── Expiry check ──────────────────────────────────────────────────────────
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  /** "Feb 14, 2027" -> Date at local midnight. null when there is no usable date. */
  function parseExpiry(raw) {
    const text = (raw || '').replace(/\s+/g, ' ').trim();
    if (!text || /^[-—–]$/.test(text) || /^(unknown|n\/a|none|never)$/i.test(text)) return null;

    const named = text.match(/([A-Za-z]{3,9}\s+\d{1,2},\s*\d{4})/);
    if (named) {
      const d = new Date(named[1]);
      if (!isNaN(d.getTime())) { d.setHours(0, 0, 0, 0); return d; }
    }
    const numeric = text.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (numeric) return new Date(Number(numeric[3]), Number(numeric[1]) - 1, Number(numeric[2]));

    const iso = text.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));

    const loose = new Date(text);
    if (!isNaN(loose.getTime())) { loose.setHours(0, 0, 0, 0); return loose; }
    return null;
  }

  const collected = [];
  for (const [key, rec] of rows) {
    const wo = (rec.cells.get(woKey) || '').split(' ')[0].trim();
    if (!wo) continue;
    collected.push({
      key: key,
      sort: rec.page * 100000 + rec.order,
      wo: wo,
      expiryText: rec.cells.get(expiryKey) || '',
    });
  }
  collected.sort((a, b) => a.sort - b.sort);

  // "Most recent" relies on the table being sorted newest-first, which is its
  // default. If it has been re-sorted, the top LIMIT rows are not the newest —
  // say so rather than quietly returning the wrong 50.
  let sortWarning = '';
  const receivedHeader = Array.from(grid.querySelectorAll('[role="columnheader"][aria-sort]'))
    .find((h) => /received/i.test(h.textContent || ''));
  const sorted = Array.from(grid.querySelectorAll('[role="columnheader"][aria-sort]'))
    .find((h) => (h.getAttribute('aria-sort') || 'none') !== 'none');
  if (!receivedHeader || receivedHeader.getAttribute('aria-sort') !== 'descending') {
    sortWarning = sorted
      ? 'Table is sorted by "' + (sorted.textContent || '').replace(/\s+/g, ' ').trim() +
        '" (' + sorted.getAttribute('aria-sort') + '), so these are not the newest ' + LIMIT + '.'
      : 'Table sort order could not be read, so these may not be the newest ' + LIMIT + '.';
  }

  const totalSeen = collected.length;
  const recent = collected.slice(0, LIMIT);

  const kept = [], expired = [], unknown = [];
  for (const row of recent) {
    const when = parseExpiry(row.expiryText);
    if (when === null) {
      unknown.push(row);
      if (INCLUDE_UNKNOWN_EXPIRY) kept.push(row);
    } else if (when.getTime() < today.getTime()) {
      row.expiryDate = when;
      expired.push(row);
    } else {
      row.expiryDate = when;
      kept.push(row);
    }
  }

  let list = kept.map((r) => r.wo);
  const beforeDedupe = list.length;
  if (DEDUPE) list = Array.from(new Set(list));
  const output = list.join('\n');

  // ── Result panel ──────────────────────────────────────────────────────────
  const old = document.getElementById('gantry-wo-scraper');
  if (old) old.remove();

  const wrap = document.createElement('div');
  wrap.id = 'gantry-wo-scraper';
  wrap.style.cssText =
    'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.45);' +
    'display:flex;align-items:center;justify-content:center;font:13px/1.5 system-ui,sans-serif';

  const panel = document.createElement('div');
  panel.style.cssText =
    'background:#fff;color:#111;border-radius:12px;width:min(520px,92vw);max-height:86vh;' +
    'display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.35);overflow:hidden';

  const detail = [
    kept.length + ' work order' + (kept.length === 1 ? '' : 's') + ' ready to paste',
    expired.length + ' dropped as expired',
    unknown.length
      ? unknown.length + ' with no readable expiry (' + (INCLUDE_UNKNOWN_EXPIRY ? 'included' : 'excluded') + ')'
      : null,
    DEDUPE && beforeDedupe !== list.length ? beforeDedupe - list.length + ' duplicate(s) collapsed' : null,
    'from the ' + recent.length + ' most recent of ' + totalSeen + ' on screen',
  ].filter(Boolean).join(' · ');

  const head = document.createElement('div');
  head.style.cssText = 'padding:16px 18px 10px;border-bottom:1px solid #eee';
  head.innerHTML =
    '<div style="font-weight:700;font-size:15px">Gantry work orders</div>' +
    '<div style="color:#666;margin-top:4px;font-size:12px"></div>';
  head.lastElementChild.textContent = detail;

  if (sortWarning) {
    const warn = document.createElement('div');
    warn.style.cssText =
      'margin-top:8px;padding:8px 10px;border-radius:6px;font-size:12px;' +
      'background:#fff4e5;border:1px solid #f5c98b;color:#8a5a00';
    warn.textContent = sortWarning + ' Sort by Received (newest first) and run it again.';
    head.append(warn);
  }

  const area = document.createElement('textarea');
  area.value = output;
  area.readOnly = true;
  area.style.cssText =
    'flex:1;min-height:220px;margin:14px 18px;padding:10px;border:1px solid #ddd;border-radius:8px;' +
    'font:12px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace;resize:vertical;white-space:pre';

  const foot = document.createElement('div');
  foot.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;padding:0 18px 16px;align-items:center';

  const note = document.createElement('span');
  note.style.cssText = 'margin-right:auto;color:#888;font-size:11px';

  const copyBtn = document.createElement('button');
  copyBtn.textContent = 'Copy';
  copyBtn.style.cssText =
    'padding:8px 16px;border:0;border-radius:8px;background:#1b6ef3;color:#fff;font-weight:600;cursor:pointer';

  const closeBtn = document.createElement('button');
  closeBtn.textContent = 'Close';
  closeBtn.style.cssText =
    'padding:8px 16px;border:1px solid #ddd;border-radius:8px;background:#fff;color:#333;cursor:pointer';

  const doCopy = async () => {
    try {
      await navigator.clipboard.writeText(output);
      copyBtn.textContent = 'Copied';
    } catch (e) {
      area.focus();
      area.select();
      copyBtn.textContent = 'Press Ctrl+C';
    }
    setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1800);
  };

  copyBtn.addEventListener('click', doCopy);
  closeBtn.addEventListener('click', () => wrap.remove());
  wrap.addEventListener('click', (e) => { if (e.target === wrap) wrap.remove(); });

  if (expired.length) {
    note.textContent = 'Expired: ' + expired.slice(0, 6).map((r) => r.wo).join(', ') +
      (expired.length > 6 ? ' +' + (expired.length - 6) + ' more' : '');
  }

  foot.append(note, copyBtn, closeBtn);
  panel.append(head, area, foot);
  wrap.append(panel);
  document.body.append(wrap);

  area.focus();
  area.select();
  doCopy();

  // Full detail for anyone who wants it.
  console.log('[Gantry] kept', kept);
  console.log('[Gantry] expired', expired);
  console.log('[Gantry] unknown expiry', unknown);
})();
