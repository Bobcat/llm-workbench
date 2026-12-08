import { api } from '../../plugins/translation-services/api.js';
import { escapeHtml, formatApiError } from '../../shared/ui-helpers.js';
import { publishWorkflowBusy } from '../../shared/workflow-activity.js';

// The PDF to Markdown view: a PDF goes to translation-services' pdf_to_markdown task
// (/api/pdf-translation/markdown-requests). Its Markdown comes back with each display formula as
// LaTeX where the gate took the model's reading, and as its source text where it did not. The
// source PDF and the rendered Markdown stand side by side; under them, what became of each
// formula the route chose for the model. The Markdown is rendered with markdown-it, sanitised
// with DOMPurify, and its $$ blocks are set with KaTeX: the LaTeX is the gate's own, of a closed
// language, so KaTeX's output goes in after the sanitising.

const POLL_INTERVAL_MS = 900;
const TERMINAL_STATES = new Set(['completed', 'failed', 'cancelled']);
const DISPLAY_MATH = /^\$\$\n([\s\S]*?)\n\$\$$/gm;
const COMMENT = /<!--\s*([\s\S]*?)\s*-->/g;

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
            <h3>Formulas the route chose for the model</h3>
            <table class="pdf-markdown-formula-table">
              <thead><tr><th>Page</th><th>Row</th><th>Model's answer</th><th>Gate</th><th>Written</th></tr></thead>
              <tbody id="mdFormulaRows"></tbody>
            </table>
          </section>
        </div>
      </div>
    </div>`;

  const $ = (id) => container.querySelector(`#${id}`);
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
  const formulas = $('mdFormulas');
  const formulaRows = $('mdFormulaRows');

  let requestId = null;
  let timer = null;
  let failures = 0;
  let objectUrl = null;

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
    stopPolling();
    requestId = null;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = null;
    inputPreview.removeAttribute('src');
    output.hidden = true;
    output.innerHTML = '';
    pending.hidden = true;
    download.hidden = true;
    formulas.hidden = true;
    formulaRows.innerHTML = '';
    summary.textContent = '';
    stageLoaded.hidden = true;
    dropzone.hidden = false;
    container.classList.remove('is-loaded');
    setStatus('');
  }

  async function submit(file) {
    reset();
    objectUrl = URL.createObjectURL(file);
    inputPreview.src = objectUrl;
    dropzone.hidden = true;
    stageLoaded.hidden = false;
    container.classList.add('is-loaded');
    pending.hidden = false;
    pendingLabel.textContent = 'Submitting…';
    const formData = new FormData();
    formData.append('request_json', JSON.stringify({}));
    formData.append('document_file', file);
    try {
      const result = await api.submitPdfMarkdownRequest(formData);
      requestId = String(result.request_id || '');
      setStatus(`Request ${requestId}`);
      startPolling();
    } catch (error) {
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
    if (!requestId) return;
    let body;
    try {
      body = await api.getPdfRequest(requestId);
      failures = 0;
    } catch (error) {
      failures += 1;
      if (failures >= 5) {
        stopPolling();
        pending.hidden = true;
        setStatus(formatApiError(error), true);
      }
      return;
    }
    pendingLabel.textContent = `${body.state}${body.stage ? ` — ${body.stage}` : ''}`;
    if (!TERMINAL_STATES.has(body.state)) return;
    stopPolling();
    pending.hidden = true;
    if (body.state !== 'completed') {
      const error = body.error || {};
      setStatus(`${body.state}: ${error.code || ''} ${error.message || ''}`.trim(), true);
      return;
    }
    await showResult();
  }

  async function showResult() {
    try {
      const [markdown, record, report] = await Promise.all([
        api.getPdfArtifactText(requestId, 'markdown'),
        api.getPdfArtifactJson(requestId, 'formulas'),
        api.getPdfArtifactJson(requestId, 'report'),
      ]);
      output.innerHTML = renderMarkdown(markdown);
      output.hidden = false;
      download.href = api.pdfArtifactUrl(requestId, 'markdown');
      download.download = `${requestId}.md`;
      download.hidden = false;
      renderFormulas(record.readings || []);
      const recognition = report.recognition || {};
      summary.textContent = recognition.model
        ? `${recognition.formulas_taken} of ${recognition.formulas_chosen} chosen formulas as LaTeX (${recognition.model})`
        : 'No formula model: every formula keeps its source text';
      setStatus(`Request ${requestId} completed`);
    } catch (error) {
      setStatus(formatApiError(error), true);
    }
  }

  function renderFormulas(readings) {
    formulaRows.innerHTML = readings.map((reading) => `
      <tr class="${reading.latex ? 'is-taken' : 'is-fallback'}">
        <td>${escapeHtml(String(reading.page))}</td>
        <td>${escapeHtml(String(reading.row))}</td>
        <td><code>${escapeHtml(reading.answer ?? '—')}</code></td>
        <td>${reading.latex ? 'taken' : escapeHtml(reading.fallback || '')}</td>
        <td>${reading.latex ? mathHtml(reading.latex) : '<span class="pdf-markdown-note">source text</span>'}</td>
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

  container.__onActivate = () => startPolling();
  container.__onDeactivate = () => stopPolling();
  return container;
}

// The Markdown as HTML: each $$ block set by KaTeX, each comment the writer left (a page, a
// formula kept as source text) shown as a note, the rest by markdown-it and DOMPurify.
export function renderMarkdown(text) {
  const pieces = [];
  const keep = (piece) => `WBPIECE${pieces.push(piece) - 1}WB`;
  let source = String(text || '').replace(DISPLAY_MATH, (_match, latex) => `\n\n${keep({ math: latex })}\n\n`);
  source = source.replace(COMMENT, (_match, note) => keep({ note }));
  const markdown = window.markdownit({ html: false, linkify: true });
  const html = window.DOMPurify.sanitize(markdown.render(source));
  return html
    .replace(/<p>WBPIECE(\d+)WB<\/p>/g, (_match, index) => pieceHtml(pieces[Number(index)]))
    .replace(/WBPIECE(\d+)WB/g, (_match, index) => pieceHtml(pieces[Number(index)]));
}

function pieceHtml(piece) {
  if (piece.math !== undefined) return `<div class="pdf-markdown-math">${mathHtml(piece.math)}</div>`;
  return `<span class="pdf-markdown-note">${escapeHtml(piece.note)}</span>`;
}

function mathHtml(latex) {
  try {
    return window.katex.renderToString(latex, { displayMode: true, throwOnError: true, trust: false });
  } catch (error) {
    return `<pre class="pdf-markdown-math-error">${escapeHtml(latex)}\n${escapeHtml(String(error.message || error))}</pre>`;
  }
}
