import React, { useEffect, useMemo, useState } from 'react';
import Papa from 'papaparse';
import { fillAcousticTemplate, fillIterableTemplate, fillVerveTemplate, fillNewWOsIntoAcousticRows, fillNewWOsIntoVerveRows, fillNewWOsIntoIterableRows, rebalanceSheet, daypartSheet, repairGapSpacing, spaceAcrossSheets, parsePriorIterableSheet, parsePriorVerveSheet, fillSheetFirstComeFirstServed } from './templateFiller';
import { downloadCSV } from './csvGenerator';
import AcousticTemplateViewer from './AcousticTemplateViewer';

// ─── Shared viewer wrapper (re-used by both ESP cards) ───────────────────────

function GridViewerButton({ label, color, filled, filename, onOpen }) {
  return (
    <div className="flex gap-2">
      <button
        onClick={onOpen}
        className={`flex-1 py-2.5 rounded-xl text-sm font-semibold text-white shadow-sm transition-all ${color}`}
      >
        {label}
      </button>
      <button
        onClick={() => downloadCSV(filename, filled.csvString)}
        className="px-4 py-2.5 rounded-xl text-sm font-medium border border-gray-200 text-gray-500 hover:text-gray-700 hover:border-gray-300 transition-all"
      >
        Save CSV
      </button>
    </div>
  );
}

// ─── Acoustic card ────────────────────────────────────────────────────────────

function AcousticTransferCard({ filled, regularWorkorders, uniqueCount, manualMode }) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const date = new Date().toISOString().slice(0, 10);
  const filename = `acoustic_filled_${date}.csv`;

  // Only show the workorders that are actually placed on the sheet
  const activeWOs = regularWorkorders.slice(0, uniqueCount);
  const previewWOs = activeWOs.slice(0, 8);
  const moreCount = activeWOs.length - previewWOs.length;

  return (
    <>
      <div className="rounded-2xl border-2 border-green-200 overflow-hidden">
        <div className="px-5 py-4 bg-green-50">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-base text-green-800">Acoustic</h3>
              <p className="text-sm mt-0.5 text-green-600">
                {filled.headerIndices.length} lists · {uniqueCount} workorder{uniqueCount !== 1 ? 's' : ''} sent on every list
              </p>
            </div>
            <div className="text-3xl font-black text-green-200">{uniqueCount}</div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1">
            {previewWOs.map(wo => (
              <span key={wo} className="px-1.5 py-0.5 bg-green-100 text-green-700 rounded font-mono text-[10px] font-semibold">{wo}</span>
            ))}
            {moreCount > 0 && (
              <span className="px-1.5 py-0.5 bg-green-100 text-green-500 rounded text-[10px]">+{moreCount} more</span>
            )}
          </div>
        </div>
        <div className="px-5 py-4 bg-white space-y-3">
          <GridViewerButton
            label="Open & Copy Grid"
            color="bg-green-600 hover:bg-green-700"
            filled={filled}
            filename={filename}
            onOpen={() => setViewerOpen(true)}
          />
          <div className="text-xs text-gray-400 space-y-0.5 pt-1 border-t border-gray-50">
            <p><span className="text-gray-600 font-medium">FPDS_SEND</span> → {manualMode ? `${uniqueCount} workorders in entry order` : `Top ${uniqueCount} workorders`}, each sent once per list (no repeats on the same list)</p>
            <p><span className="text-gray-600 font-medium">Recent_Active</span> → Filled only after FPDS slots are satisfied</p>
          </div>
        </div>
      </div>

      {viewerOpen && (
        <AcousticTemplateViewer
          title="Acoustic"
          rows={filled.rows}
          headerIndices={filled.headerIndices}
          filename={filename}
          csvString={filled.csvString}
          onClose={() => setViewerOpen(false)}
        />
      )}
    </>
  );
}

// ─── Iterable card ────────────────────────────────────────────────────────────

function IterableTransferCard({ filled, regularWorkorders, manualMode }) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const date = new Date().toISOString().slice(0, 10);
  const filename = `iterable_filled_${date}.csv`;

  const previewWOs = regularWorkorders.slice(0, 6);
  const moreCount = regularWorkorders.length - previewWOs.length;

  return (
    <>
      <div className="rounded-2xl border-2 border-amber-200 overflow-hidden">
        <div className="px-5 py-4 bg-amber-50">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-base text-amber-800">Iterable</h3>
              <p className="text-sm mt-0.5 text-amber-600">
                {filled.headerIndices.length} lists · {manualMode ? 'same work orders as Acoustic' : 'top WOs shared with Acoustic'}
              </p>
            </div>
            <div className="text-3xl font-black text-amber-200">{regularWorkorders.length}</div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1">
            {previewWOs.map(wo => (
              <span key={wo} className="px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded font-mono text-[10px] font-semibold">{wo}</span>
            ))}
            {moreCount > 0 && (
              <span className="px-1.5 py-0.5 bg-amber-100 text-amber-500 rounded text-[10px]">+{moreCount} more</span>
            )}
          </div>
        </div>
        <div className="px-5 py-4 bg-white space-y-3">
          <GridViewerButton
            label="Open & Copy Grid"
            color="bg-amber-500 hover:bg-amber-600"
            filled={filled}
            filename={filename}
            onOpen={() => setViewerOpen(true)}
          />
          <div className="text-xs text-gray-400 space-y-0.5 pt-1 border-t border-gray-50">
            <p><span className="text-gray-600 font-medium">{manualMode ? 'Same pool across ESPs' : 'Top WOs shared across ESPs'}</span> — {manualMode ? 'your work orders reach Iterable audiences too' : 'same highest-ranked picks as Acoustic reach Iterable audiences too'}</p>
            <p><span className="text-gray-600 font-medium">GANGBUSTERS → RISING</span> slots filled {manualMode ? 'in entry order' : 'by score'} · NL slots untouched · SOFT ASK rows blank</p>
            {!manualMode && (
              <p><span className="text-gray-600 font-medium">Gap-fill backup</span> — eligible CUT workorders (≥1 donation, net positive) included to maximise slot coverage</p>
            )}
          </div>
        </div>
      </div>

      {viewerOpen && (
        <AcousticTemplateViewer
          title="Iterable"
          rows={filled.rows}
          headerIndices={filled.headerIndices}
          filename={filename}
          csvString={filled.csvString}
          onClose={() => setViewerOpen(false)}
        />
      )}
    </>
  );
}

// ─── Verve card ───────────────────────────────────────────────────────────────

function VerveTransferCard({ filled, regularWorkorders, manualMode }) {
  const [viewerOpen, setViewerOpen] = useState(false);
  const date = new Date().toISOString().slice(0, 10);
  const filename = `verve_filled_${date}.csv`;

  const previewWOs = regularWorkorders.slice(0, 6);
  const moreCount = regularWorkorders.length - previewWOs.length;

  return (
    <>
      <div className="rounded-2xl border-2 border-purple-200 overflow-hidden">
        <div className="px-5 py-4 bg-purple-50">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-base text-purple-800">Verve</h3>
              <p className="text-sm mt-0.5 text-purple-600">
                {filled.headerIndices.length} lists · {manualMode ? 'same work orders as Acoustic + Iterable' : 'top WOs shared with Acoustic + Iterable'}
              </p>
            </div>
            <div className="text-3xl font-black text-purple-200">{regularWorkorders.length}</div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1">
            {previewWOs.map(wo => (
              <span key={wo} className="px-1.5 py-0.5 bg-purple-100 text-purple-700 rounded font-mono text-[10px] font-semibold">{wo}</span>
            ))}
            {moreCount > 0 && (
              <span className="px-1.5 py-0.5 bg-purple-100 text-purple-500 rounded text-[10px]">+{moreCount} more</span>
            )}
            {regularWorkorders.length === 0 && (
              <span className="text-[11px] text-purple-400 italic">No deployable workorders available</span>
            )}
          </div>
        </div>
        <div className="px-5 py-4 bg-white space-y-3">
          <GridViewerButton
            label="Open & Copy Grid"
            color="bg-purple-600 hover:bg-purple-700"
            filled={filled}
            filename={filename}
            onOpen={() => setViewerOpen(true)}
          />
          <div className="text-xs text-gray-400 space-y-0.5 pt-1 border-t border-gray-50">
            <p><span className="text-gray-600 font-medium">{manualMode ? 'Same pool across all ESPs' : 'Top WOs shared across all ESPs'}</span> — {manualMode ? 'every work order reaches all three ESPs on the same day' : 'strongest creative reaches every audience on the same day'}</p>
            <p><span className="text-gray-600 font-medium">TOP PREFORMERS → GANGBUSTERS</span> slots filled · NEW / RECENT ACTIVE left blank</p>
            <p><span className="text-gray-600 font-medium">1-hour gap</span> between sends of the same workorder across all lists</p>
          </div>
        </div>
      </div>

      {viewerOpen && (
        <AcousticTemplateViewer
          title="Verve"
          rows={filled.rows}
          headerIndices={filled.headerIndices}
          filename={filename}
          csvString={filled.csvString}
          onClose={() => setViewerOpen(false)}
        />
      )}
    </>
  );
}

// ─── Coming-soon placeholder card ────────────────────────────────────────────

function ComingSoonCard({ espName }) {
  return (
    <div className="rounded-2xl border-2 border-gray-200 overflow-hidden">
      <div className="px-5 py-4 bg-gray-50">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-base text-gray-600">{espName}</h3>
            <p className="text-sm mt-0.5 text-gray-400">Template transfer coming soon</p>
          </div>
          <span className="px-2 py-1 rounded-lg text-xs font-semibold bg-gray-100 text-gray-400">Soon</span>
        </div>
      </div>
      <div className="px-5 py-4 bg-white">
        <div className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-gray-100 rounded-xl p-6">
          <span className="text-2xl opacity-30">🔒</span>
          <p className="text-xs text-gray-400 text-center">
            {espName} template transfer will be enabled in a future update
          </p>
        </div>
      </div>
    </div>
  );
}

// NOTE: Individual workorder bans are now managed dynamically via the "Block WO" button
// in the header and stored in localStorage. They are passed as the `blockedWOs` prop.
// Hardcoded prefix bans (applied to every pool, cannot be overridden): AG, PR, RC

// ─── Prior-sheet rotation storage ─────────────────────────────────────────────
//
// Iterable and Verve avoid putting a piece in the time column it held on the
// previous sheet.  Each day keeps ONE entry (its latest run), and today's entry is
// never used as the "previous" one, so generating twice in a day gives the same
// sheet instead of rotating against itself.
const SHEET_HISTORY_KEY = 'esp_sheet_history';

const localDay = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time

function readSheetHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(SHEET_HISTORY_KEY) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function loadPriorSheets() {
  const prior = readSheetHistory().filter(e => e.day < localDay()).pop();
  const toMap = cols => new Map((cols || []).map(([wo, c]) => [wo, new Set(c)]));
  return prior
    ? { iterable: toMap(prior.iterable), verve: toMap(prior.verve) }
    : { iterable: null, verve: null };
}

function saveTodaysSheets(iterableCsv, verveCsv) {
  const toList = map => [...map].map(([wo, cols]) => [wo, [...cols]]);
  const today = localDay();
  const entry = { day: today, iterable: toList(parsePriorIterableSheet(iterableCsv)), verve: toList(parsePriorVerveSheet(verveCsv)) };
  const earlier = readSheetHistory().filter(e => e.day < today).slice(-1);
  try {
    localStorage.setItem(SHEET_HISTORY_KEY, JSON.stringify([...earlier, entry]));
    // Undated copies from the old scheme: no way to tell which day they were from.
    localStorage.removeItem('esp_prior_iterable');
    localStorage.removeItem('esp_prior_verve');
  } catch { /* quota exceeded or private browsing — silently skip */ }
}

// ─── Tomorrow-mode note ───────────────────────────────────────────────────────

function RestedNote({ rested }) {
  return (
    <p className="text-xs text-indigo-600 bg-indigo-50 rounded-lg px-3 py-2 leading-relaxed">
      {rested.length > 0
        ? <><strong>Resting tomorrow ({rested.length}):</strong> <span className="font-mono">{rested.join(', ')}</span>. Their gross fell two days running or their donations collapsed, so the next-best pieces take their slots.</>
        : 'No ranked pieces are declining, so nothing is rested tomorrow.'}
    </p>
  );
}

// After coverage (every pooled piece once), leftover slots go to pieces in
// proportion to √ average gross per day sent.  These caps are soft: they spread the
// first round of repeats across the pool, then any slots still open keep following
// dollars past them.  The real ceiling is the 60-min gap, about 12 sends a day.
const REPEAT_MAX = 4;
const BLOCKBUSTER_MAX = 6;

// ── Recency ⇄ revival mix (the "goldilocks" dial) ────────────────────────────
// Acoustic/Iterable deploy at most DISTINCT_TARGET distinct workorders, ranked by
// RECENT performance — so the sheet stays lean and current instead of overloaded
// with old pieces.  Of those, REVIVAL_BUDGET slots are reserved for proven
// "evergreen" winners (heavy 30-day gross, net-positive) that aren't hot right
// now — the "sneak revival" pieces.  Raise REVIVAL_BUDGET to lean on proven
// history, lower it to lean on recency.
// 60 is the tightest Acoustic can go and still keep 60 min between repeats of a
// piece; at 45 the spacing rule starts breaking.  Verve uses the full pool.
const DISTINCT_TARGET   = 60;   // max distinct ranked WOs on Acoustic/Iterable
const REVIVAL_BUDGET    = 15;   // of those, reserved for proven-dormant revival
const RECENT_MIN_SCORE  = 10;   // min recency score to be deployable at all
const REVIVAL_MIN_GROSS = 1000; // 30-day gross to qualify as a revival winner

// ─── Main TransferCenter ──────────────────────────────────────────────────────

export default function DownloadCenter({ results, onReset, blockedWOs = new Set(), newWorkorders = [], manualMode = false }) {
  const { acoustic, iterable, cut, allWorkorders } = results;
  // 0 = off, 1 = Tomorrow Mode, 2 = 2-Day Mode
  const [dayMode, setDayMode] = useState(0);

  // ── Prior-sheet rotation: the last sheets generated on an EARLIER day ────────
  // Read once on mount so the whole session rotates against the same sheets.
  const priorSheets = useMemo(loadPriorSheets, []);

  // ── Build workorder pools ──────────────────────────────────────────────────
  //
  // All deployable (non-CUT) workorders sorted by score (already are).
  // SLF workorders → Acoustic SEND ALL slots only.
  // Regular (non-SLF, non-NL) workorders → split between Acoustic and Iterable
  //   so the two ESPs never share the same workorder.
  //
  const { acousticRegular, slfWorkorders, acousticFilled, acousticUsedCount, iterableRegular, iterableFilled, verveRegular, verveFilled, blockbusterReport, manualStats, testedNewWOs = [], restedWOs = [] } =
    useMemo(() => {
      // ── Work-order-only mode ────────────────────────────────────────────────
      // No performance data means nothing to rank, so none of the scoring
      // machinery below applies. Fill first-come-first-served instead: entry
      // order, an even spread, and at most one send per list.
      if (manualMode) {
        const pool = allWorkorders
          .map(w => w.workorder)
          .filter(wo =>
            !/^NL/i.test(wo) &&
            !/^AG/i.test(wo) &&
            !/^PR/i.test(wo) &&
            !/^RC/i.test(wo) &&
            !blockedWOs.has(wo)
          );
        const aF = fillSheetFirstComeFirstServed('acoustic', pool, { dayMode });
        const iF = fillSheetFirstComeFirstServed('iterable', pool, { dayMode });
        const vF = fillSheetFirstComeFirstServed('verve',    pool, { dayMode });
        const placed = new Set();
        aF.headerIndices.forEach(hi => {
          for (const off of [1, 7]) {
            const cr = aF.rows[hi + off] || [];
            for (let c = 9; c < cr.length; c++) {
              const v = (cr[c] || '').trim();
              if (v && !/^NL/i.test(v)) placed.add(v);
            }
          }
        });
        return {
          acousticRegular: pool,
          slfWorkorders: pool.filter(wo => /^SLF/i.test(wo)),
          acousticFilled: aF,
          acousticUsedCount: placed.size,
          iterableRegular: pool,
          iterableFilled: iF,
          verveRegular: pool,
          verveFilled: vF,
          blockbusterReport: [],
          manualStats: { acoustic: aF.stats, iterable: iF.stats, verve: vF.stats },
        };
      }

      const deployable = allWorkorders.filter(wo => wo.tier !== 'CUT');

      // Hand-entered work orders go through the same exclusions as the ranked
      // pool.  The fillNewWOs* passes place whatever they are given verbatim, so
      // without this a blocked or AG/PR/RC code typed into the box would reach
      // the sheets even though the rules exclude it everywhere else.
      const enteredWOs = (newWorkorders || []).filter(wo =>
        !/^NL/i.test(wo) &&
        !/^AG/i.test(wo) &&
        !/^PR/i.test(wo) &&
        !/^RC/i.test(wo) &&
        !blockedWOs.has(wo)
      );

      // "New" ends at the first result.  Once a piece shows donations or any net
      // movement in the uploaded files it has been sent, so it competes in the
      // ranked pool like everything else.  A row that is all zeros proves nothing,
      // so that piece keeps its test.  Every piece is on one side or the other.
      const testedSet = new Set(allWorkorders.filter(w => w.totalDonations > 0 || w.totalRaise !== 0).map(w => w.workorder));
      const testedNewWOs = enteredWOs.filter(wo => testedSet.has(wo));
      const eligibleNewWOs = enteredWOs.filter(wo => !testedSet.has(wo));
      const newSet = new Set(eligibleNewWOs);

      // Slot weight: √ of average gross per day sent (or the 30-day daily average,
      // whichever is higher).  The root keeps extras spread across the strong
      // pieces instead of hoarding on #1, since we have no per-send data.
      const weightOf = new Map(allWorkorders.map(w => [w.workorder, Math.sqrt(Math.max(0, w.strength || 0, (w.hist30Gross || 0) / 30))]));
      const blockbusterSet = new Set(allWorkorders.filter(w => w.isBlockbuster).map(w => w.workorder));
      // Latest send raised nothing: one Acoustic re-test slot, nothing elsewhere.
      const coldSet = new Set(allWorkorders.filter(w => w.isCold).map(w => w.workorder));
      const byStrength = (a, b) => (b.strength || 0) - (a.strength || 0) || (b.recencyScore || 0) - (a.recencyScore || 0);

      const slf = deployable.filter(wo => wo.isSLF).map(wo => wo.workorder);
      const deployableOk = deployable.filter(wo =>
        !wo.isSLF &&
        !newSet.has(wo.workorder) &&
        !/^NL/i.test(wo.workorder) &&
        !/^AG/i.test(wo.workorder) &&
        !/^PR/i.test(wo.workorder) &&
        !/^RC/i.test(wo.workorder) &&
        !blockedWOs.has(wo.workorder)
      );

      // ── Curated pool: recency-primary + a capped revival budget ─────────────
      // Kyle's feedback: Acoustic was overloaded with old/irrelevant WOs.  Rank
      // by RECENT performance and cap the distinct count so the sheet stays lean;
      // keep only a small budget of proven "evergreen" winners as sneak-revival
      // supplements (not the entire 30-day tail).
      // Cut 3-day noise: a piece must have shown up in ≥2 of the 3 daily files to
      // be a "recent winner" — unless it's genuinely new content (a fresh debut),
      // which we still want frontloaded.  This stops a single-day spike from
      // jumping the queue on one data point.
      // Ranked by average gross per day sent — the dollars themselves, not the score.
      const recentRanked = [...deployableOk]
        .filter(w => !w.isCold && ((w.daysPresent ?? 3) >= 2 || (w.newContentBonus || 0) > 0))
        .sort(byStrength);
      const recentPool = recentRanked
        .filter(w => (w.recencyScore || 0) >= RECENT_MIN_SCORE)
        .slice(0, DISTINCT_TARGET - REVIVAL_BUDGET);
      const recentSet = new Set(recentPool.map(w => w.workorder));
      const revivalPool = deployableOk
        .filter(w => !recentSet.has(w.workorder) && (w.expectedGross || 0) >= REVIVAL_MIN_GROSS && (w.hist30Gross || 0) > 0)
        .sort((a, b) => (b.expectedGross || 0) - (a.expectedGross || 0))
        .slice(0, REVIVAL_BUDGET);
      const revivalSet = new Set(revivalPool.map(w => w.workorder));

      // Pad to DISTINCT_TARGET with next-best deployable pieces so there are enough
      // distinct workorders to fill the sheet WITHOUT repeating any winner past its
      // cap (a small pool would force over-repetition = the fatigue we're avoiding).
      const chosen = new Set([...recentPool, ...revivalPool].map(w => w.workorder));
      const filler = deployableOk
        .filter(w => !chosen.has(w.workorder))
        .sort((a, b) => (a.isCold ? 1 : 0) - (b.isCold ? 1 : 0) || byStrength(a, b))
        .slice(0, Math.max(0, DISTINCT_TARGET - chosen.size));

      // Recent winners lead the ordering; revival then filler sit behind them.
      const regular = [...recentPool, ...revivalPool, ...filler].map(w => w.workorder);
      // Verve keeps the full deployable pool (Kyle only flagged Acoustic clutter).
      const fullRegular = deployableOk.filter(w => !w.isCold).sort(byStrength).map(w => w.workorder);
      const warmRegular = regular.filter(wo => !coldSet.has(wo));
      // Daypart priority: recent-hot pieces land in morning slots, proven/revival
      // pieces get pushed to the afternoon (so Kyle can read new wins early).
      const priorityOf = new Map(allWorkorders.filter(w => !newSet.has(w.workorder)).map(w => [w.workorder, w.recencyScore || 0]));

      // ── Tomorrow's pools ────────────────────────────────────────────────────
      // Same ranking as today, except pieces whose gross fell two days running (or
      // whose donations collapsed) sit out and the next-best pieces move up.  Winners that are holding keep running.
      const decliningSet = new Set(allWorkorders.filter(w => w.isDeclining).map(w => w.workorder));
      const rest = list => { const kept = list.filter(wo => !decliningSet.has(wo)); return kept.length ? kept : list; };
      const regularTmr = rest([...new Set([...regular, ...fullRegular])]).slice(0, DISTINCT_TARGET);
      const restedWOs = dayMode > 0 ? regular.filter(wo => decliningSet.has(wo) && !regularTmr.includes(wo)) : [];
      const warm = list => list.filter(wo => !coldSet.has(wo));

      // 1. Fill Acoustic, then rebalance: every deployable piece appears at least
      //    once, and the leftover slots are spread across the top pieces so strong
      //    creative repeats a few times.  Each day is balanced on its own pool.
      const aFilled = fillAcousticTemplate(regular, { dayMode, tomorrowPool: regularTmr });
      const acousticDays = [{ crOffs: [1], pool: regular }];
      if (dayMode > 0) acousticDays.push({ crOffs: [7], pool: regularTmr });
      for (const { crOffs, pool } of acousticDays) {
        rebalanceSheet(aFilled.rows, aFilled.headerIndices, pool, { crOffs, maxRepeat: REPEAT_MAX, weightOf, blockbusterSet, blockbusterCap: BLOCKBUSTER_MAX, coldSet });
        // Daypart: within each list, frontload recent-hot pieces into the earlier
        // time slots and push proven/revival pieces to the afternoon.
        daypartSheet(aFilled.rows, aFilled.headerIndices, { crOffs, priorityOf });
        // Guarantee ≥60-min spacing of the same WO across lists (the hard rule).
        repairGapSpacing(aFilled.rows, aFilled.headerIndices, { crOffs, pool: warm(pool) });
      }

      // 2. Collect every unique non-SLF workorder actually placed in Acoustic Creative rows.
      //    Only look at col > 8 — cols 0-8 contain dates and row-type labels, not workorders.
      const acousticUsed = new Set();
      aFilled.headerIndices.forEach(hi => {
        const creativeRow = aFilled.rows[hi + 1] || [];
        for (let col = 9; col < creativeRow.length; col++) {
          const v = (creativeRow[col] || '').trim();
          if (v && !/^SLF/i.test(v) && !/^NL/i.test(v)) acousticUsed.add(v);
        }
      });

      // Eligible CUT = at least 1 donation (totalDonations) AND net positive (totalRaise > 0),
      //    non-SLF, non-NL, non-AG, non-PR. Lower-priority gap-fill appended to all three ESP pools.
      const eligibleCut = cut
        .filter(wo =>
          !wo.isSLF &&
          !newSet.has(wo.workorder) &&
          !/^NL/i.test(wo.workorder) &&
          !/^AG/i.test(wo.workorder) &&
          !/^PR/i.test(wo.workorder) &&
          !/^RC/i.test(wo.workorder) &&
          !blockedWOs.has(wo.workorder)
        )
        .filter(wo => wo.totalDonations >= 1 && wo.totalRaise > 0 && !wo.isCold)
        .map(wo => wo.workorder);

      // 3. Iterable gets the full ranked pool — Eligible CUT appended as gap-fill.
      const iterablePool = [...warmRegular, ...eligibleCut];
      const iterableTmrPool = rest([...warm(regularTmr), ...eligibleCut]);

      const iFilled = fillIterableTemplate(iterablePool, { dayMode, tomorrowPool: iterableTmrPool, priorSheet: priorSheets.iterable });

      // 4. Verve also gets the full pool — prior-sheet rotation + per-template gap rules
      //    keep the same workorder from landing in the same time-slot column two days in a row.
      const vervePool = [...fullRegular, ...eligibleCut];
      const verveTmrPool = rest(vervePool);
      const vFilled = fillVerveTemplate(vervePool, { dayMode, tomorrowPool: verveTmrPool, priorSheet: priorSheets.verve });

      // ── New Work Orders: every new piece gets a read on all three ESPs ──
      // Per-piece, per-deployment-day quota: Acoustic 1, Verve 4, Iterable 3
      // (NEW_WO_SLOTS_PER_ESP).  Fill order is Iterable → Acoustic → Verve, and a
      // shared 80-min gap tracker keeps the same piece from going out twice
      // inside 80 minutes across ANY of them — a subscriber can sit on lists in
      // more than one ESP.  On Verve and Iterable the quota is spent on
      // NEW/RECENT ACTIVE slots the main filler leaves empty; Acoustic has no
      // reserved tier, so its single send displaces a RECENT ACTIVE placement.
      // Afterwards the ranked pool fills whatever's left so the sheets are always
      // totally full with good creative (today + tomorrow when in tomorrow mode).
      if (eligibleNewWOs.length > 0 || vervePool.length > 0 || iterablePool.length > 0) {
        const sharedNewWOTracker = new Map();
        // Tightest sheet first: the 80-min gap is shared, so whoever runs last picks
        // over columns the others already blocked.  Iterable has ~57 usable slots a
        // day against ~440 on Acoustic and ~346 on Verve.
        // Acoustic runs after its own rebalance/daypart/repairGap so those passes
        // can't relocate or overwrite the new placements.
        fillNewWOsIntoIterableRows(iFilled.rows, iFilled.headerIndices, eligibleNewWOs, sharedNewWOTracker, iterablePool, dayMode, 0.5, undefined, iterableTmrPool);
        fillNewWOsIntoAcousticRows(aFilled.rows, aFilled.headerIndices, eligibleNewWOs, sharedNewWOTracker, dayMode);
        fillNewWOsIntoVerveRows(vFilled.rows, vFilled.headerIndices, eligibleNewWOs, sharedNewWOTracker, vervePool, dayMode, undefined, verveTmrPool);
        // Verve gets the same gap-repair Iterable/Acoustic already get (it was the
        // only ESP without a cleanup pass): kills same-list repeats and guarantees
        // the ≥60-min same-WO spacing deployers were flagging.  No rebalance/daypart
        // here on purpose — Verve deliberately favours fresh pieces over
        // concentrating volume on top gangbusters, so we only de-dup and space.
        // Iterable then gets the same rebalance as Acoustic (coverage + top-piece
        // repeats); eligible-CUT gap-fillers can be repurposed to cover real
        // deployable pieces.  Last, the three sheets are spaced against each other.
        const days = [{ a: 1, i: 1, v: 1, regular: warmRegular, iterable: iterablePool, verve: vervePool }];
        if (dayMode > 0) days.push({ a: 7, i: 8, v: 7, regular: warm(regularTmr), iterable: iterableTmrPool, verve: verveTmrPool });
        for (const d of days) {
          repairGapSpacing(vFilled.rows, vFilled.headerIndices, { crOffs: [d.v], pool: d.verve, locked: newSet });
          rebalanceSheet(iFilled.rows, iFilled.headerIndices, d.regular, { crOffs: [d.i], maxRepeat: REPEAT_MAX, weightOf, blockbusterSet, blockbusterCap: BLOCKBUSTER_MAX, reclaim: eligibleCut, coldSet });
          daypartSheet(iFilled.rows, iFilled.headerIndices, { crOffs: [d.i], priorityOf });
          repairGapSpacing(iFilled.rows, iFilled.headerIndices, { crOffs: [d.i], pool: d.iterable, locked: newSet });
          spaceAcrossSheets([
            { ...iFilled, crOff: d.i, segOff: d.i + 2 },
            { ...vFilled, crOff: d.v, segOff: d.v + 1 },
            { ...aFilled, crOff: d.a, segOff: d.a + 1 },
          ], { movable: new Set(priorityOf.keys()), pool: d.verve });
        }
      }
      for (const filled of [aFilled, iFilled, vFilled]) filled.csvString = Papa.unparse(filled.rows);

      // ── Vanished-tail diagnostic ────────────────────────────────────────────
      // Revenue historically came from a few blockbuster deployments.  Surface
      // the biggest 30-day gross earners and how hard they're being sent now, so
      // it's obvious if the home-run tail is being suppressed (CUT, blocked, or
      // barely deployed) rather than genuinely gone.
      const countIn = (rows, hi0, offs, wo) => {
        let n = 0;
        for (const hi of hi0) for (const off of offs) { const cr = rows[hi + off] || []; for (let c = 9; c < cr.length; c++) if ((cr[c] || '').trim() === wo) n++; }
        return n;
      };
      const blockbusterReport = allWorkorders
        .filter(w => (w.hist30Gross || 0) >= 500)
        .sort((a, b) => (b.hist30Gross || 0) - (a.hist30Gross || 0))
        .slice(0, 30)
        .map(w => {
          const blocked = blockedWOs.has(w.workorder);
          const aSends = blocked ? 0 : countIn(aFilled.rows, aFilled.headerIndices, [1, 7], w.workorder);
          const iSends = blocked ? 0 : countIn(iFilled.rows, iFilled.headerIndices, [1, 8], w.workorder);
          const concern = blocked ? 'blocked' : w.tier === 'CUT' ? 'cut' : (aSends + iSends) === 0 ? 'not deployed' : null;
          return { workorder: w.workorder, hist30Gross: w.hist30Gross, tier: w.tier, isBlockbuster: !!w.isBlockbuster, aSends, iSends, concern };
        });

      return {
        acousticRegular:   regular,
        slfWorkorders:     slf,
        acousticFilled:    aFilled,
        acousticUsedCount: acousticUsed.size,
        iterableRegular:   iterablePool,
        iterableFilled:    iFilled,
        verveRegular:      vervePool,
        verveFilled:       vFilled,
        blockbusterReport,
        testedNewWOs,
        restedWOs,
      };
    }, [allWorkorders, dayMode, [...blockedWOs].sort().join(','), newWorkorders.join(','), manualMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Save generated sheets to localStorage so the next session can avoid
  //    repeating the same workorder in the same time-slot column ────────────────
  useEffect(() => {
    if (!iterableFilled?.csvString || !verveFilled?.csvString) return;
    saveTodaysSheets(iterableFilled.csvString, verveFilled.csvString);
  }, [iterableFilled?.csvString, verveFilled?.csvString]);

  // Unique non-SLF workorders actually placed in Acoustic's creative rows
  const acousticUniqueCount = acousticUsedCount;

  // One send per list means a short work-order list cannot fill every slot.
  // Surface the fill rate so empty slots read as the expected consequence
  // rather than a fault, and say what would fill them.
  const manualFill = useMemo(() => {
    if (!manualMode || !manualStats) return null;
    const parts = Object.values(manualStats);
    const slots = parts.reduce((a, p) => a + p.slotsSeen, 0);
    const filled = parts.reduce((a, p) => a + p.slotsFilled, 0);
    if (slots === 0) return null;
    return {
      slots,
      filled,
      pct: Math.round((filled / slots) * 100),
      minSends: Math.min(...parts.map(p => p.minSends)),
      maxSends: Math.max(...parts.map(p => p.maxSends)),
    };
  }, [manualMode, manualStats]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="bg-gradient-to-r from-indigo-600 to-blue-600 px-6 py-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-white font-bold text-lg">Transfer to Deployment Sheets</h2>
              <p className="text-indigo-100 text-sm mt-1">
                {manualMode
                  ? 'First come, first served — even spread, one send per list, no performance data used'
                  : 'Top-ranked workorders scheduled across all ESPs — strongest creative reaches every audience'}
              </p>
            </div>
            <button
              onClick={onReset}
              className="text-indigo-100 hover:text-white text-sm font-medium border border-indigo-400 hover:border-white px-4 py-2 rounded-lg transition-colors"
            >
              {manualMode ? 'Start Over' : 'New Analysis'}
            </button>
          </div>
        </div>

        {/* Summary counts — tiers only mean something when scoring ran */}
        {manualMode ? (
          <div className="grid grid-cols-2 divide-x divide-gray-100 border-b border-gray-100">
            <div className="px-6 py-4 text-center">
              <div className="text-2xl font-bold text-blue-600">{allWorkorders.length}</div>
              <div className="text-xs text-gray-500 mt-0.5">WORK ORDERS</div>
            </div>
            <div className="px-6 py-4 text-center">
              <div className="text-2xl font-bold text-gray-400">—</div>
              <div className="text-xs text-gray-500 mt-0.5">NOT RANKED</div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 divide-x divide-gray-100 border-b border-gray-100">
            <div className="px-6 py-4 text-center">
              <div className="text-2xl font-bold text-green-600">{acoustic.length}</div>
              <div className="text-xs text-gray-500 mt-0.5">TOP TIER</div>
            </div>
            <div className="px-6 py-4 text-center">
              <div className="text-2xl font-bold text-amber-500">{iterable.length}</div>
              <div className="text-xs text-gray-500 mt-0.5">SECOND TIER</div>
            </div>
            <div className="px-6 py-4 text-center">
              <div className="text-2xl font-bold text-red-400">{cut.length}</div>
              <div className="text-xs text-gray-500 mt-0.5">CUT</div>
            </div>
          </div>
        )}

        <div className="px-6 py-4 flex items-center justify-between gap-4">
          <p className="text-xs text-gray-400 leading-relaxed flex-1">
            {manualMode
              ? 'Work orders are placed in the order you entered them, spread evenly across Acoustic, Iterable and Verve, and sent at most once per list.'
              : 'Top workorders are scheduled on every ESP — the strongest creative reaches Acoustic, Iterable, and Verve audiences simultaneously.'}
            {' '}Click <strong className="text-gray-600">Open & Copy Grid</strong> to view and copy each filled sheet.
          </p>
          <div className="flex-shrink-0 flex items-center rounded-xl border border-gray-200 overflow-hidden text-sm font-semibold">
            {[
              { label: 'Today', value: 0 },
              { label: '🌙 Tomorrow', value: 1 },
              { label: '📅 2-Day', value: 2 },
            ].map(({ label, value }) => (
              <button
                key={value}
                onClick={() => setDayMode(value)}
                className={`px-3 py-2 transition-all border-r border-gray-200 last:border-r-0
                  ${dayMode === value
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white text-gray-500 hover:bg-gray-50'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {manualMode && manualFill && (
          <div className="px-6 pb-4">
            <p className={`text-xs rounded-lg px-3 py-2 leading-relaxed border
              ${manualFill.pct >= 90
                ? 'text-green-700 bg-green-50 border-green-200'
                : 'text-amber-700 bg-amber-50 border-amber-200'}`}>
              <strong>{manualFill.filled} of {manualFill.slots} slots filled ({manualFill.pct}%)</strong> from{' '}
              {allWorkorders.length} work order{allWorkorders.length !== 1 ? 's' : ''} — {manualFill.minSends}–{manualFill.maxSends} sends each,
              one per list at most.
              {manualFill.pct < 90 && ' The rest stay empty because a piece can only go out once per list and must keep a 60-minute gap from its own other sends. Around 50 work orders fills every sheet.'}
            </p>
          </div>
        )}
        {testedNewWOs.length > 0 && (
          <div className="px-6 pb-4">
            <p className="text-xs text-blue-700 bg-blue-50 rounded-lg px-3 py-2 leading-relaxed">
              <strong>{testedNewWOs.length} of the work orders you entered already {testedNewWOs.length === 1 ? 'has' : 'have'} results</strong>, so {testedNewWOs.length === 1 ? 'it is' : 'they are'} ranked on those instead of getting new-piece slots:{' '}
              <span className="font-mono">{testedNewWOs.join(', ')}</span>
            </p>
          </div>
        )}
        {dayMode === 1 && (
          <div className="px-6 pb-4 space-y-2">
            <p className="text-xs text-indigo-600 bg-indigo-50 rounded-lg px-3 py-2 leading-relaxed">
              <strong>Tomorrow Mode</strong> — Tomorrow rows pre-filled with workorders rotated to the opposite half of the day.
            </p>
            {!manualMode && <RestedNote rested={restedWOs} />}
          </div>
        )}
        {dayMode === 2 && (
          <div className="px-6 pb-4 space-y-2">
            <p className="text-xs text-indigo-600 bg-indigo-50 rounded-lg px-3 py-2 leading-relaxed">
              <strong>2-Day Mode</strong> — Rotated twice as far from tomorrow's sheet. Use to pre-schedule two days ahead without overlapping Tomorrow Mode sends.
            </p>
            {!manualMode && <RestedNote rested={restedWOs} />}
          </div>
        )}
      </div>

      {/* Home-run tail diagnostic */}
      {blockbusterReport && blockbusterReport.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-gray-800">🎯 Home-run tail — top 30-day gross earners</h3>
              <p className="text-xs text-gray-400 mt-0.5">Send volume now tracks expected dollars. Red = a big earner that isn't deploying (cut, blocked, or suppressed).</p>
            </div>
            {(() => { const c = blockbusterReport.filter(r => r.concern).length; return (
              <span className={`text-xs font-semibold px-2 py-1 rounded ${c ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'}`}>
                {c ? `${c} not deploying` : 'all deploying ✓'}
              </span>
            ); })()}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-gray-400 border-b border-gray-50">
                <tr><th className="text-left px-4 py-2 font-medium">Workorder</th><th className="text-right px-3 py-2 font-medium">30-day gross</th><th className="text-center px-3 py-2 font-medium">Tier</th><th className="text-center px-3 py-2 font-medium">Acoustic ×</th><th className="text-center px-3 py-2 font-medium">Iterable ×</th></tr>
              </thead>
              <tbody>
                {blockbusterReport.map(r => (
                  <tr key={r.workorder} className={`border-b border-gray-50 ${r.concern ? 'bg-red-50' : ''}`}>
                    <td className="px-4 py-1.5 font-mono font-semibold text-gray-700">{r.workorder}{r.isBlockbuster && <span className="ml-1 text-[9px] text-amber-500">★</span>}</td>
                    <td className="px-3 py-1.5 text-right text-gray-600">${Math.round(r.hist30Gross).toLocaleString()}</td>
                    <td className="px-3 py-1.5 text-center text-gray-500">{r.concern ? <span className="text-red-600 font-semibold">{r.concern}</span> : r.tier.replace('_TIER', '')}</td>
                    <td className="px-3 py-1.5 text-center font-semibold text-green-700">{r.aSends}</td>
                    <td className="px-3 py-1.5 text-center font-semibold text-amber-600">{r.iSends}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ESP Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <AcousticTransferCard
          manualMode={manualMode}
          filled={acousticFilled}
          regularWorkorders={acousticRegular}
          uniqueCount={acousticUniqueCount}
        />
        <IterableTransferCard
          manualMode={manualMode}
          filled={iterableFilled}
          regularWorkorders={iterableRegular}
        />
        <VerveTransferCard
          manualMode={manualMode}
          filled={verveFilled}
          regularWorkorders={verveRegular}
        />
      </div>
    </div>
  );
}
