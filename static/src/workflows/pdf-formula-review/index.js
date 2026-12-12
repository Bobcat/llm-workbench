import { api } from '../../plugins/translation-services/api.js';
import { escapeHtml, formatApiError } from '../../shared/ui-helpers.js';

// The Formula review view: translation-services' check of its formula gate by a person (its design,
// decision 31). A review set is one PDF-to-Markdown run; each item is a formula the gate judged, its
// crop of the source page beside the LaTeX to judge: the gate's where it took the formula, and where
// it refused it against or without evidence the reading it refused, the model's answer or, for a unit
// of one glyph that went to no model, the glyph's own reading. KaTeX sets both as the PDF
// to Markdown view does; a taken inline number is still written as its source text in the download.
// An answer for a set that is no longer shown changes only that set, and a set is read only once a
// verdict on its way is saved. The person says whether the two show the same formula:
// right (J), wrong (F) or unclear (U); Backspace takes a verdict away, and ← and → walk the items.
// A verdict goes to translation-services at once, and holds there for that crop and that LaTeX.

const PURIFY = { ADD_TAGS: ['semantics', 'annotation'], ADD_ATTR: ['encoding'] };
const KEYS = { j: 'right', f: 'wrong', u: 'unclear' };
const KIND_LABEL = { taken: 'taken by the gate', against: 'refused: against the evidence', without: 'refused: without evidence' };
const FILTERS = {
  open: (item) => !item.verdict,
  all: () => true,
  taken: (item) => item.kind === 'taken',
  refused: (item) => item.kind !== 'taken',
  findings: (item) => (item.kind === 'taken' && item.verdict === 'wrong') || (item.kind !== 'taken' && item.verdict === 'right'),
  unclear: (item) => item.verdict === 'unclear',
};

export function createPdfFormulaReviewView() {
  const container = document.createElement('div');
  container.className = 'translation-prompts-view pdf-formula-review-view';
  container.innerHTML = `
    <div class="pdf-formula-review-bar">
      <select id="frSet" aria-label="Review set"></select>
      <select id="frFilter" aria-label="Which items">
        <option value="open">Open</option>
        <option value="all">All</option>
        <option value="taken">Taken</option>
        <option value="refused">Refused</option>
        <option value="findings">Findings</option>
        <option value="unclear">Unclear</option>
      </select>
      <button type="button" id="frReload" title="Reload the sets">Reload</button>
      <span class="pdf-formula-review-position" id="frPosition"></span>
    </div>
    <div class="pdf-formula-review-score" id="frScore"></div>
    <div class="pdf-formula-review-item" id="frItem" hidden>
      <div class="pdf-formula-review-meta" id="frMeta"></div>
      <div class="pdf-formula-review-pair">
        <figure><figcaption>Source</figcaption><img id="frCrop" alt="The formula's crop of the source page"></figure>
        <figure><figcaption id="frRenderCaption"></figcaption><div id="frRender" class="pdf-formula-review-render"></div></figure>
      </div>
      <pre class="pdf-formula-review-latex" id="frLatex"></pre>
      <div class="pdf-formula-review-actions">
        <button type="button" data-verdict="right">Same formula <kbd>J</kbd></button>
        <button type="button" data-verdict="wrong">Not the same <kbd>F</kbd></button>
        <button type="button" data-verdict="unclear">Unclear <kbd>U</kbd></button>
        <button type="button" data-verdict="">Clear <kbd>⌫</kbd></button>
        <span class="pdf-formula-review-spacer"></span>
        <button type="button" id="frPrev">← Previous</button>
        <button type="button" id="frNext">Next →</button>
      </div>
    </div>
    <div class="translation-prompts-inline-status" id="frStatus"></div>`;

  const $ = (id) => container.querySelector(`#${id}`);
  const setSelect = $('frSet');
  const filterSelect = $('frFilter');
  const status = $('frStatus');
  let current = null; // the set shown, with its items and score
  let place = 0; // the item shown, by its place in the set
  let sending = false;
  let generation = 0; // the latest load; an answer to an older one is dropped
  let pending = Promise.resolve(); // settles once the verdict on its way is saved or failed

  function setStatus(text, isError = false) {
    status.textContent = text || '';
    status.classList.toggle('is-error', Boolean(isError));
  }

  function visible() {
    if (!current) return [];
    const keep = FILTERS[filterSelect.value] || FILTERS.all;
    return current.items.map((item, index) => ({ item, index })).filter(({ item }) => keep(item));
  }

  async function loadSets(selected) {
    const mine = ++generation;
    try {
      await pending;
      const { sets } = await api.listFormulaReviewSets();
      if (mine !== generation) return;
      setSelect.innerHTML = sets.length
        ? sets.map((entry) => `<option value="${escapeHtml(entry.id)}">${escapeHtml(describe(entry))}</option>`).join('')
        : '<option value="">No review sets yet: make one from a run in PDF to Markdown</option>';
      if (selected && sets.some((entry) => entry.id === selected)) setSelect.value = selected;
      await loadSet(setSelect.value);
    } catch (error) {
      if (mine === generation) setStatus(formatApiError(error), true);
    }
  }

  async function loadSet(setId) {
    const mine = ++generation;
    current = null;
    $('frItem').hidden = true;
    $('frScore').textContent = '';
    if (!setId) return;
    try {
      await pending;
      const set = await api.getFormulaReviewSet(setId);
      if (mine !== generation) return;
      current = set;
      place = firstFrom(0);
      setStatus('');
      show();
    } catch (error) {
      if (mine === generation) setStatus(formatApiError(error), true);
    }
  }

  // The first item from ``index`` on that the filter keeps, or the first it keeps at all.
  function firstFrom(index) {
    const kept = visible();
    const next = kept.find((entry) => entry.index >= index) || kept[0];
    return next ? next.index : -1;
  }

  function step(direction) {
    const kept = visible();
    if (!kept.length) return;
    const at = kept.findIndex((entry) => entry.index === place);
    const next = at < 0 ? 0 : (at + direction + kept.length) % kept.length;
    place = kept[next].index;
    show();
  }

  function show() {
    renderScore();
    const item = current && place >= 0 ? current.items[place] : null;
    const kept = visible();
    $('frPosition').textContent = current ? `${kept.length} of ${current.items.length} in view` : '';
    if (!item || !FILTERS[filterSelect.value](item)) {
      $('frItem').hidden = true;
      if (current) setStatus(kept.length ? '' : 'No items in this view.');
      return;
    }
    $('frItem').hidden = false;
    $('frCrop').src = api.formulaReviewCropUrl(current.id, item.id);
    $('frRenderCaption').textContent = item.kind === 'taken' ? 'Accepted LaTeX'
      : item.one_glyph ? 'Glyph reading (refused)' : 'Model answer (refused)';
    $('frRender').innerHTML = window.DOMPurify.sanitize(mathHtml(item.shown, item.display), PURIFY);
    $('frLatex').textContent = item.kind === 'taken' && item.answer && item.answer !== item.shown
      ? `${item.shown}\n${item.one_glyph ? 'glyph reading' : 'model'}: ${item.answer}` : item.shown;
    const notes = [KIND_LABEL[item.kind], item.display ? 'display' : 'inline', `page ${item.page}`];
    if (item.reshaped) notes.push('set from the source by the gate');
    if (item.one_glyph) notes.push('one glyph, no model');
    $('frMeta').innerHTML = `${notes.map(escapeHtml).join(' · ')}<span class="pdf-formula-review-verdict" data-verdict="${escapeHtml(item.verdict || '')}">${escapeHtml(item.verdict || 'open')}</span>`;
  }

  function renderScore() {
    if (!current) return;
    const { taken, refused, let_through_wrongly: wrongly, of_them_reshaped: reshaped, refused_wrongly: refusedWrongly } = current.score;
    const row = (counts) => `right ${counts.right} · wrong ${counts.wrong} · unclear ${counts.unclear} · open ${counts.open}`;
    const notJudged = Object.entries(current.not_judged || {}).map(([reason, count]) => `${reason} ${count}`).join(' · ');
    $('frScore').innerHTML = `
      <div><strong>Let through wrongly: ${wrongly}</strong> (set from the source: ${reshaped}) · <strong>Refused wrongly: ${refusedWrongly}</strong></div>
      <div>Taken: ${row(taken)}</div>
      <div>Refused on the evidence: ${row(refused)}</div>
      <div class="pdf-formula-review-muted">Not judged: ${escapeHtml(notJudged || 'none')} · gate ${escapeHtml(current.gate_version || '?')} · ${escapeHtml(current.model || '?')}</div>`;
  }

  async function judge(verdict) {
    const set = current;
    const item = set && place >= 0 ? set.items[place] : null;
    if (!item || sending) return;
    sending = true;
    let saved;
    pending = new Promise((resolve) => { saved = resolve; });
    try {
      const judged = await api.judgeFormulaReviewItem(set.id, item.id, verdict || null);
      item.verdict = judged.verdict;
      set.score = judged.score;
      if (set !== current) return;
      setStatus('');
      if (verdict) {
        // On to the next item the view keeps; in the open view this one has just left it.
        const after = visible().find((entry) => entry.index > place);
        place = after ? after.index : firstFrom(0);
      }
      show();
    } catch (error) {
      if (set === current) setStatus(formatApiError(error), true);
    } finally {
      sending = false;
      saved();
    }
  }

  setSelect.addEventListener('change', () => loadSet(setSelect.value));
  filterSelect.addEventListener('change', () => {
    place = firstFrom(Math.max(place, 0));
    show();
  });
  $('frReload').addEventListener('click', () => loadSets(setSelect.value));
  $('frPrev').addEventListener('click', () => step(-1));
  $('frNext').addEventListener('click', () => step(1));
  container.querySelectorAll('[data-verdict]').forEach((button) => {
    if (button.tagName === 'BUTTON') button.addEventListener('click', () => judge(button.dataset.verdict));
  });
  document.addEventListener('keydown', (event) => {
    if (!container.isConnected || event.ctrlKey || event.metaKey || event.altKey) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    const key = event.key.toLowerCase();
    if (KEYS[key]) judge(KEYS[key]);
    else if (event.key === 'Backspace') judge('');
    else if (event.key === 'ArrowRight') step(1);
    else if (event.key === 'ArrowLeft') step(-1);
    else return;
    event.preventDefault();
  });

  container.__onActivate = () => loadSets(setSelect.value);
  return container;
}

function describe(entry) {
  const judged = entry.items - entry.score.taken.open - entry.score.refused.open;
  return `${entry.request_id} · ${entry.items} formulas, ${judged} judged · ${entry.built}`;
}

function mathHtml(latex, displayMode) {
  try {
    return window.katex.renderToString(latex, { displayMode, throwOnError: true, trust: false });
  } catch (error) {
    return `<pre class="pdf-markdown-math-error">${escapeHtml(latex)}\n${escapeHtml(String(error.message || error))}</pre>`;
  }
}
