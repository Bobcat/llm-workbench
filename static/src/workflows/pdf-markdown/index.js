import { api } from '../../plugins/translation-services/api.js';
import { escapeHtml, formatApiError } from '../../shared/ui-helpers.js';
import { publishWorkflowBusy } from '../../shared/workflow-activity.js';

// The PDF to Markdown view: a PDF goes to translation-services' pdf_to_markdown task
// (/api/pdf-translation/markdown-requests). Its Markdown comes back with each display formula as
// LaTeX where the gate took the model's reading, and as its source text where it did not. The
// source PDF and the rendered Markdown stand side by side; under them, what became of each
// formula the route chose for the model.
//
// The Markdown is parsed by markdown-it with rules for what the writer itself writes: a $$ block
// is a display formula and $…$ in a line an inline one, both set by KaTeX, and a comment stays
// unseen. The writer escapes every $ and < of source text, and markdown-it's escape rule reads
// those before these rules do, so source text never reads as any of them. A table is the
// writer's HTML block (tables design 5.6): markdown-it reads no HTML, so a rule takes exactly the
// writer's form, its rows and cells with their spans, and in a cell text with the writer's
// entities, line breaks, links, $…$ formulas and comments; it builds the table itself, the text
// escaped again. Any other HTML stays text. DOMPurify cleans the whole HTML, KaTeX's with it. Only a file with
// a PDF header is shown and sent, and its preview is always of the PDF type: the browser's PDF
// viewer shows it, never as a page of this origin.

const POLL_INTERVAL_MS = 900;
const TERMINAL_STATES = new Set(['completed', 'failed', 'cancelled']);
// What KaTeX writes besides HTML: its MathML, with the TeX as an annotation.
const PURIFY = { ADD_TAGS: ['semantics', 'annotation'], ADD_ATTR: ['encoding'] };
// A line that is one comment and nothing else, the comment holding no end of a comment.
const COMMENT_LINE = /^<!--(?:(?!-->)[^\n])*-->$/;
// The writer's table: a row is one line of cells, a cell its spans and its content.
const TABLE_ROW = /^<tr>((?:<td(?: rowspan="[1-9]\d*")?(?: colspan="[1-9]\d*")?>.*?<\/td>)*)<\/tr>$/;
const TABLE_CELL = /<td(?: rowspan="([1-9]\d*)")?(?: colspan="([1-9]\d*)")?>(.*?)<\/td>/g;
// In a cell: a formula, a line break, a link's start and end, a comment; the rest is text.
const CELL_PART = /(\$[^$]*\$)|(<br>)|<a href="([^"<>]*)">|(<\/a>)|(<!--(?:(?!-->).)*-->)/g;
const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#36;': '$' };
// A PDF reader looks for the header in the first kilobyte.
const PDF_HEADER = '%PDF-';

export function createPdfMarkdownView() {
  const container = document.createElement('div');
  container.className = 'translation-prompts-view translation-requests-view pdf-markdown-view';
  container.innerHTML = `
    <div class="translation-prompts-shell">
      <div class="translation-prompts-main">
        <div class="translation-requests-content translation-requests-stacked">
          <section class="translation-requests-stage">
            <div class="translation-requests-stage-bar">
              <div class="translation-requests-bar-left">
                <span class="pdf-markdown-summary" id="mdSummary"></span>
              </div>
              <div class="translation-requests-bar-right translation-requests-loaded-only">
                <button type="button" id="mdReview" class="pdf-translation-download" title="Make a review set of this run's formulas, for the Formula review view" hidden>Review formulas</button>
                <a id="mdDownload" class="pdf-translation-download" download hidden>Download Markdown</a>
                <button type="button" id="mdReset" class="translation-requests-reset" title="Choose another PDF" aria-label="Choose another PDF">✕</button>
              </div>
            </div>

            <div class="translation-requests-dropzone" id="mdDropzone">
              <input id="mdFile" type="file" accept="application/pdf" hidden>
              <div class="translation-requests-dropzone-drop">
                <svg class="translation-requests-dropzone-cloud" viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M7 18a4 4 0 0 1 0-8 5.5 5.5 0 0 1 10.5-1.5A3.5 3.5 0 0 1 18 18H7z"/>
                  <path d="M12 15V9m-2.5 2.5L12 9l2.5 2.5"/>
                </svg>
                <div class="translation-requests-dropzone-hint">Drag and drop a PDF with a text layer</div>
              </div>
              <div class="translation-requests-dropzone-sep"></div>
              <div class="translation-requests-dropzone-choose">
                <span>Or choose a file</span>
                <button type="button" id="mdBrowseBtn" class="translation-requests-browse-btn">Browse your files</button>
              </div>
            </div>

            <div class="translation-requests-stage-loaded" id="mdStageLoaded" hidden>
              <div class="translation-requests-frames">
                <div class="translation-preview-block translation-requests-frame-original">
                  <div class="translation-preview-frame pdf-markdown-frame">
                    <iframe id="mdInputPreview" title="Source PDF"></iframe>
                  </div>
                </div>
                <div class="translation-preview-block translation-requests-frame-translated">
                  <div class="translation-preview-frame pdf-markdown-frame">
                    <div id="mdOutput" class="pdf-markdown-output" hidden></div>
                    <div id="mdOutputPending" class="translation-preview-pending" hidden>
                      <div class="translation-spinner" aria-hidden="true"></div>
                      <div class="translation-preview-pending-label" id="mdPendingLabel">Converting…</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div class="translation-prompts-inline-status translation-requests-status" id="mdStatus"></div>
          </section>

          <section class="pdf-markdown-formulas" id="mdFormulas" hidden>
            <h3>Formulas the route chose</h3>
            <table class="pdf-markdown-formula-table">
              <thead><tr><th>Page</th><th>Row</th><th>Model's answer</th><th>Gate</th><th>Accepted LaTeX</th></tr></thead>
              <tbody id="mdFormulaRows"></tbody>
            </table>
          </section>
        </div>
      </div>
    </div>`;

  const $ = (id) => container.querySelector(`#${id}`);
  const stage = container.querySelector('.translation-requests-stage');
  const dropzone = $('mdDropzone');
  const fileInput = $('mdFile');
  const stageLoaded = $('mdStageLoaded');
  const inputPreview = $('mdInputPreview');
  const output = $('mdOutput');
  const pending = $('mdOutputPending');
  const pendingLabel = $('mdPendingLabel');
  const status = $('mdStatus');
  const summary = $('mdSummary');
  const download = $('mdDownload');
  const review = $('mdReview');
  const formulas = $('mdFormulas');
  const formulaRows = $('mdFormulaRows');

  let requestId = null;
  let timer = null;
  let failures = 0;
  let objectUrl = null;
  // Each upload is a generation of the view. What an await brings back for an older one is
  // dropped: a reset or a new upload makes it so.
  let generation = 0;
  // The generation whose poll is under way: one at a time for an upload, and an older upload's
  // slow poll does not hold a newer one up.
  let polling = null;

  function setStatus(text, isError = false) {
    status.textContent = text || '';
    status.classList.toggle('is-error', Boolean(isError));
  }

  function stopPolling() {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    publishWorkflowBusy('pdf-markdown', false);
  }

  function reset() {
    generation += 1;
    stopPolling();
    requestId = null;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
    inputPreview.removeAttribute('src');
    output.hidden = true;
    output.innerHTML = '';
    pending.hidden = true;
    download.hidden = true;
    review.hidden = true;
    formulas.hidden = true;
    formulaRows.innerHTML = '';
    summary.textContent = '';
    stageLoaded.hidden = true;
    dropzone.hidden = false;
    // The shared stage styles show the bar's loaded-only controls, the reset among them, by this class.
    stage.classList.remove('has-image');
    setStatus('');
  }

  async function submit(file) {
    reset();
    const mine = generation;
    const pdf = await isPdf(file);
    if (mine !== generation) return;
    if (!pdf) {
      setStatus('Not a PDF: choose a PDF file', true);
      return;
    }
    objectUrl = URL.createObjectURL(new Blob([file], { type: 'application/pdf' }));
    inputPreview.src = objectUrl;
    dropzone.hidden = true;
    stageLoaded.hidden = false;
    stage.classList.add('has-image');
    pending.hidden = false;
    pendingLabel.textContent = 'Submitting…';
    const formData = new FormData();
    formData.append('request_json', JSON.stringify({}));
    formData.append('document_file', file);
    try {
      const result = await api.submitPdfMarkdownRequest(formData);
      if (mine !== generation) return;
      requestId = String(result.request_id || '');
      setStatus(`Request ${requestId}`);
      startPolling();
    } catch (error) {
      if (mine !== generation) return;
      pending.hidden = true;
      setStatus(formatApiError(error), true);
    }
  }

  function startPolling() {
    if (!requestId || timer !== null) return;
    failures = 0;
    publishWorkflowBusy('pdf-markdown', true);
    timer = setInterval(pollOnce, POLL_INTERVAL_MS);
    pollOnce();
  }

  async function pollOnce() {
    // One poll at a time: a slow answer is not overtaken by the next tick.
    if (!requestId || polling === generation) return;
    const mine = generation;
    const id = requestId;
    polling = mine;
    let body;
    try {
      body = await api.getPdfRequest(id);
    } catch (error) {
      if (mine !== generation) return;
      failures += 1;
      if (failures >= 5) {
        stopPolling();
        pending.hidden = true;
        setStatus(formatApiError(error), true);
      }
      return;
    } finally {
      if (polling === mine) polling = null;
    }
    if (mine !== generation) return;
    failures = 0;
    pendingLabel.textContent = `${body.state}${body.stage ? ` — ${body.stage}` : ''}`;
    if (!TERMINAL_STATES.has(body.state)) return;
    stopPolling();
    pending.hidden = true;
    if (body.state !== 'completed') {
      const error = body.error || {};
      setStatus(`${body.state}: ${error.code || ''} ${error.message || ''}`.trim(), true);
      return;
    }
    await showResult(id, mine);
  }

  async function showResult(id, mine) {
    try {
      const [markdown, record, report] = await Promise.all([
        api.getPdfArtifactText(id, 'markdown'),
        api.getPdfArtifactJson(id, 'formulas'),
        api.getPdfArtifactJson(id, 'report'),
      ]);
      if (mine !== generation) return;
      output.innerHTML = renderMarkdown(markdown);
      output.hidden = false;
      download.href = api.pdfArtifactUrl(id, 'markdown');
      download.download = `${id}.md`;
      download.hidden = false;
      renderFormulas(record.readings || []);
      const recognition = report.recognition || {};
      // Only a run the model read has answers to review (translation-services' decision 31).
      review.hidden = !recognition.model;
      summary.textContent = recognition.model
        ? `${recognition.formulas_taken} of ${recognition.formulas_chosen} chosen formulas taken by the gate (${recognition.model})`
        : 'No formula model: every formula keeps its source text';
      setStatus(`Request ${id} completed`);
    } catch (error) {
      if (mine !== generation) return;
      setStatus(formatApiError(error), true);
    }
  }

  function renderFormulas(readings) {
    formulaRows.innerHTML = readings.map((reading) => `
      <tr class="${reading.latex ? 'is-taken' : 'is-fallback'}">
        <td>${escapeHtml(String(reading.page))}</td>
        <td>${reading.row === null ? '<span class="pdf-markdown-note" title="One glyph: its own reading is its answer, and no model was asked">—</span>' : escapeHtml(String(reading.row))}</td>
        <td><code>${escapeHtml(reading.answer ?? '—')}</code></td>
        <td>${reading.latex ? 'taken' : escapeHtml(reading.fallback || '')}</td>
        <td>${reading.latex ? window.DOMPurify.sanitize(mathHtml(reading.latex), PURIFY) : '<span class="pdf-markdown-note">source text</span>'}</td>
      </tr>`).join('');
    formulas.hidden = readings.length === 0;
  }

  container.querySelector('#mdBrowseBtn').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    if (fileInput.files && fileInput.files[0]) submit(fileInput.files[0]);
    fileInput.value = '';
  });
  dropzone.addEventListener('dragover', (event) => event.preventDefault());
  dropzone.addEventListener('drop', (event) => {
    event.preventDefault();
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) submit(file);
  });
  container.querySelector('#mdReset').addEventListener('click', reset);
  review.addEventListener('click', async () => {
    const mine = generation;
    const id = requestId;
    review.disabled = true;
    try {
      const built = await api.buildFormulaReviewSet(id);
      if (mine !== generation) return;
      setStatus(`Review set ${built.id}: ${built.items} formulas, in Formula review`);
    } catch (error) {
      if (mine !== generation) return;
      setStatus(formatApiError(error), true);
    } finally {
      review.disabled = false;
    }
  });

  container.__onActivate = () => startPolling();
  container.__onDeactivate = () => stopPolling();
  return container;
}

// The Markdown as HTML: markdown-it with the writer's rules, then DOMPurify over all of it.
export function renderMarkdown(text) {
  return window.DOMPurify.sanitize(markdownParser().render(String(text || '')), PURIFY);
}

let parser = null;

function markdownParser() {
  if (parser) return parser;
  parser = window.markdownit({ html: false, linkify: true });
  parser.block.ruler.before('fence', 'writer_display_math', displayMath);
  parser.block.ruler.before('fence', 'writer_comment_line', commentLine, { alt: ['paragraph'] });
  parser.block.ruler.before('fence', 'writer_table', writerTable, { alt: ['paragraph'] });
  parser.inline.ruler.before('autolink', 'writer_comment', inlineComment);
  parser.inline.ruler.before('escape', 'writer_inline_math', inlineMath);
  parser.renderer.rules.writer_display_math = (tokens, index) =>
    `<div class="pdf-markdown-math">${mathHtml(tokens[index].content)}</div>\n`;
  parser.renderer.rules.writer_inline_math = (tokens, index) => mathHtml(tokens[index].content, false);
  parser.renderer.rules.writer_table = (tokens, index) => tableHtml(tokens[index].meta);
  return parser;
}

function lineAt(state, line) {
  return state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line]);
}

// $$, the LaTeX, $$, each on a line of its own: the writer's display formula.
function displayMath(state, startLine, endLine, silent) {
  if (state.sCount[startLine] - state.blkIndent >= 4 || lineAt(state, startLine) !== '$$') return false;
  let close = startLine + 1;
  while (close < endLine && lineAt(state, close) !== '$$') close += 1;
  if (close >= endLine) return false;
  if (silent) return true;
  const token = state.push('writer_display_math', 'div', 0);
  token.content = state.getLines(startLine + 1, close, state.sCount[startLine], false);
  token.map = [startLine, close + 1];
  token.block = true;
  state.line = close + 1;
  return true;
}

// A line that is one comment of the writer: unseen, as CommonMark reads an HTML comment block.
function commentLine(state, startLine, _endLine, silent) {
  if (state.sCount[startLine] - state.blkIndent >= 4 || !COMMENT_LINE.test(lineAt(state, startLine))) return false;
  if (!silent) state.line = startLine + 1;
  return true;
}

// <table>, its rows each on a line, </table>: the writer's table, read only in the writer's form.
function writerTable(state, startLine, endLine, silent) {
  if (state.sCount[startLine] - state.blkIndent >= 4 || lineAt(state, startLine) !== '<table>') return false;
  const rows = [];
  let line = startLine + 1;
  for (; line < endLine && lineAt(state, line) !== '</table>'; line += 1) {
    const row = TABLE_ROW.exec(lineAt(state, line));
    if (!row) return false;
    rows.push([...row[1].matchAll(TABLE_CELL)].map((cell) => ({
      rows: Number(cell[1] || 1), columns: Number(cell[2] || 1), content: cell[3],
    })));
  }
  if (line >= endLine) return false;
  if (silent) return true;
  const token = state.push('writer_table', 'table', 0);
  token.meta = rows;
  token.map = [startLine, line + 1];
  token.block = true;
  state.line = line + 1;
  return true;
}

function tableHtml(rows) {
  const span = (name, count) => (count > 1 ? ` ${name}="${count}"` : '');
  return `<div class="pdf-markdown-table"><table>${rows.map((cells) => `<tr>${cells.map((cell) =>
    `<td${span('rowspan', cell.rows)}${span('colspan', cell.columns)}>${cellHtml(cell.content)}</td>`).join('')}</tr>`)
    .join('')}</table></div>\n`;
}

// A cell's content: its text read back from the writer's entities and escaped again, a formula
// set by KaTeX, a link with its destination; a comment unseen.
function cellHtml(raw) {
  const text = (value) => value.replace(/&(?:amp|lt|gt|quot|#36);/g, (entity) => ENTITIES[entity]);
  let html = '';
  let open = 0;
  let last = 0;
  for (const part of raw.matchAll(CELL_PART)) {
    html += escapeHtml(text(raw.slice(last, part.index)));
    last = part.index + part[0].length;
    if (part[1]) html += mathHtml(text(part[1].slice(1, -1)), false);
    else if (part[2]) html += '<br>';
    else if (part[3] !== undefined) { html += `<a href="${escapeHtml(text(part[3]))}">`; open += 1; }
    else if (part[4]) { html += open ? '</a>' : escapeHtml(part[4]); open = Math.max(0, open - 1); }
  }
  return html + escapeHtml(text(raw.slice(last))) + '</a>'.repeat(open);
}

// A comment of the writer within a line, as after an inline formula kept as source text: unseen.
function inlineComment(state) {
  if (!state.src.startsWith('<!--', state.pos)) return false;
  const end = state.src.indexOf('-->', state.pos + 4);
  const newline = state.src.indexOf('\n', state.pos);
  if (end < 0 || (newline >= 0 && newline < end)) return false;
  state.pos = end + 3;
  return true;
}

// $, the LaTeX, $ within a line: the writer's inline formula. The gate's LaTeX holds no $.
function inlineMath(state, silent) {
  if (state.src[state.pos] !== '$') return false;
  const end = state.src.indexOf('$', state.pos + 1);
  const newline = state.src.indexOf('\n', state.pos);
  if (end <= state.pos + 1 || (newline >= 0 && newline < end)) return false;
  if (!silent) state.push('writer_inline_math', 'span', 0).content = state.src.slice(state.pos + 1, end);
  state.pos = end + 1;
  return true;
}

async function isPdf(file) {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  return String.fromCharCode(...head).includes(PDF_HEADER);
}

function mathHtml(latex, displayMode = true) {
  try {
    return window.katex.renderToString(latex, { displayMode, throwOnError: true, trust: false });
  } catch (error) {
    return `<pre class="pdf-markdown-math-error">${escapeHtml(latex)}\n${escapeHtml(String(error.message || error))}</pre>`;
  }
}
