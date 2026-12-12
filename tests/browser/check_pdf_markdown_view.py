#!/usr/bin/env python
"""Browser check for the PDF to Markdown view.

Not a pytest test, like `check_plugin_registry.py`: it starts the workbench on a free port, drives
the view in Chromium with every translation-services call answered by the check itself, and stops
the server again. No request reaches translation-services and no model runs.

    ./.venv/bin/python tests/browser/check_pdf_markdown_view.py

It checks that:

- the Markdown of a request that answers late never replaces that of a later upload, and a slow
  status poll of an older upload does not hold a later one up;
- source text that reads like a comment of the writer, or like a mark of the renderer, stays
  text, while the writer's own comments stay unseen and its $$ block and its $…$ in a line are
  set by KaTeX, beside a sum of money, marks, a link and a hard line break, through the real
  markdown-it, DOMPurify and KaTeX;
- the writer's table is a table, its spans kept, its cells' text read back from the writer's
  entities, a formula in a cell set by KaTeX beside a dollar of source text, a line break and a
  link with its destination; a table in another form stays text, as do an img tag and a script
  tag of source text;
- a file without a PDF header is neither shown nor sent, and the preview of a PDF is of the PDF
  type.

Exits non-zero and prints every problem it found.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import Route
from playwright.sync_api import sync_playwright

from check_plugin_registry import REPO_ROOT
from check_plugin_registry import Checks
from check_plugin_registry import free_port
from check_plugin_registry import wait_for_server

PDF = b"%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n"
MARKDOWN = {name: f"Text of request {name}.\n" for name in "ABCD"}

RENDER_CASES = """
async () => {
  const { renderMarkdown } = await import('./src/workflows/pdf-markdown/index.js');
  const read = (markdown) => {
    const box = document.createElement('div');
    box.innerHTML = renderMarkdown(markdown);
    return {
      text: box.textContent,
      math: box.querySelectorAll('.katex-display').length,
      html: box.querySelectorAll('.katex-html').length,
      annotation: box.querySelectorAll('annotation').length,
      scripts: box.querySelectorAll('script, iframe, object').length,
      inlineMath: box.querySelectorAll('.katex').length - box.querySelectorAll('.katex-display').length,
      links: box.querySelectorAll('a[href]').length,
      breaks: box.querySelectorAll('br').length,
      cells: box.querySelectorAll('td').length,
      rowspans: [...box.querySelectorAll('td[rowspan]')].map((cell) => cell.getAttribute('rowspan')),
      hrefs: [...box.querySelectorAll('a[href]')].map((link) => link.getAttribute('href')),
      bold: box.querySelectorAll('b').length,
      plain: (() => { box.querySelectorAll('.katex').forEach((node) => node.replaceWith('[math]')); return box.textContent; })(),
    };
  };
  return {
    escaped: read('Example \\\\<!-- editorial note --> retained.\\n'),
    mark: read('A line WBPIECE0WB of text.\\n\\n$$\\nx+1\\n$$\\n'),
    inline: read('dk<!-- formula, not decoded --> and more\\n'),
    line: read('<!-- page 2 -->\\n\\nPage text\\n'),
    backslash: read('ends in a backslash \\\\\\\\<!-- formula, not decoded --> next\\n'),
    raw: read('\\\\<img src=x onerror=alert(1)> and <script>alert(1)</script>\\n'),
    money: read('It costs \\\\$5 for $x_{1}$, or \\\\$7.\\n'),
    beside: read('a$b$c, ($d$); $\\\\mathrm{max}$.\\n'),
    link: read('See https://example.org/a_b for $a$ and $c$\\n'),
    hard: read('one $a$  \\ntwo $b$\\n'),
    table: read('<table>\\n<tr><td rowspan="2">R&amp;D &lt;b&gt; &#36;5<br>next $x&lt;1$'
                + '<a href="https://example.org/a%0Ab?q=1&amp;r=&quot;s&quot;">here</a></td><td>b</td></tr>\\n'
                + '<tr><td></td></tr>\\n</table>\\n'),
    foreign: read('<table>\\n<tr><td onclick="x">a</td></tr>\\n</table>\\n'),
  };
}
"""


def verify(base: str, checks: Checks) -> None:
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        submitted: list[str] = []
        held: list[Route] = []
        hold_a = {"on": True}
        held_status: list[Route] = []
        hold_c = {"on": True}

        def serve(route: Route) -> None:
            url, method = route.request.url, route.request.method
            if method == "POST" and url.endswith("/api/pdf-translation/markdown-requests"):
                request_id = "ABCD"[len(submitted)]
                submitted.append(request_id)
                route.fulfill(status=202, content_type="application/json",
                              body=json.dumps({"request_id": request_id, "state": "queued"}))
                return
            request_id = url.split("/requests/", 1)[1].split("/", 1)[0]
            if "/artifacts/" not in url and request_id == "C" and hold_c["on"]:
                held_status.append(route)
                return
            if "/artifacts/" not in url:
                route.fulfill(content_type="application/json", body=json.dumps(
                    {"request_id": request_id, "state": "completed", "stage": "completed"}))
                return
            artifact = url.rsplit("/", 1)[1].split("?", 1)[0]
            if request_id == "A" and artifact == "markdown" and hold_a["on"]:
                held.append(route)
                return
            if artifact == "markdown":
                route.fulfill(content_type="text/markdown", body=MARKDOWN[request_id])
            elif artifact == "formulas":
                route.fulfill(content_type="application/json", body=json.dumps({"pages": [], "readings": []}))
            else:
                route.fulfill(content_type="application/json", body=json.dumps({"recognition": {}}))

        page.route("**/api/pdf-translation/**", serve)
        page.goto(f"{base}/#pdf-markdown")
        page.wait_for_selector("#mdDropzone", timeout=10000)

        # --- a late answer for A does not replace B ---
        page.set_input_files("#mdFile", files=[{"name": "a.pdf", "mimeType": "application/pdf", "buffer": PDF}])
        for _ in range(50):
            if held:
                break
            page.wait_for_timeout(100)
        checks.check(len(held) == 1, f"the markdown of A was not requested and held: {len(held)}")
        page.click("#mdReset")
        page.set_input_files("#mdFile", files=[{"name": "b.pdf", "mimeType": "application/pdf", "buffer": PDF}])
        page.wait_for_function("() => document.querySelector('#mdOutput').textContent.includes('request B')",
                               timeout=5000)
        hold_a["on"] = False
        for route in held:
            route.fulfill(content_type="text/markdown", body=MARKDOWN["A"])
        page.wait_for_timeout(1000)
        shown = page.text_content("#mdOutput") or ""
        checks.check("request B" in shown and "request A" not in shown, f"B's output was replaced: {shown!r}")
        href = page.get_attribute("#mdDownload", "href") or ""
        checks.check("/requests/B/" in href, f"the download does not point at B: {href}")
        status = page.text_content("#mdStatus") or ""
        checks.check("B completed" in status, f"the status is not B's: {status!r}")

        # --- an older upload's slow status poll does not hold a newer one up ---
        page.click("#mdReset")
        page.set_input_files("#mdFile", files=[{"name": "c.pdf", "mimeType": "application/pdf", "buffer": PDF}])
        for _ in range(50):
            if held_status:
                break
            page.wait_for_timeout(100)
        checks.check(bool(held_status), "the status poll of C was not requested and held")
        page.click("#mdReset")
        page.set_input_files("#mdFile", files=[{"name": "d.pdf", "mimeType": "application/pdf", "buffer": PDF}])
        try:
            page.wait_for_function("() => document.querySelector('#mdOutput').textContent.includes('request D')",
                                   timeout=5000)
        except Exception:  # the check below names what was shown instead
            pass
        shown = page.text_content("#mdOutput") or ""
        checks.check("request D" in shown, f"D did not complete while C's poll was held: {shown!r}")
        hold_c["on"] = False
        for route in held_status:
            route.fulfill(content_type="application/json", body=json.dumps(
                {"request_id": "C", "state": "completed", "stage": "completed"}))
        page.wait_for_timeout(1000)
        shown = page.text_content("#mdOutput") or ""
        checks.check("request D" in shown and "request C" not in shown, f"D's output was replaced: {shown!r}")

        # --- the preview of a PDF is of the PDF type ---
        kind = page.evaluate("async () => (await (await fetch(document.querySelector('#mdInputPreview').src)).blob()).type")
        checks.check(kind == "application/pdf", f"the preview's type is {kind!r}")

        # --- a file without a PDF header is neither shown nor sent ---
        page.click("#mdReset")
        before = len(submitted)
        page.set_input_files("#mdFile", files=[{"name": "page.pdf", "mimeType": "application/pdf",
                                                 "buffer": b"<html><script>parent.hit = 1</script></html>"}])
        page.wait_for_timeout(500)
        checks.check(len(submitted) == before, "a file without a PDF header was sent")
        checks.check(page.get_attribute("#mdInputPreview", "src") is None, "a file without a PDF header is shown")
        checks.check("Not a PDF" in (page.text_content("#mdStatus") or ""), "no refusal for a file that is no PDF")

        # --- the renderer's cases, with the real markdown-it, DOMPurify and KaTeX ---
        cases = page.evaluate(RENDER_CASES)
        checks.check("<!-- editorial note --> retained." in cases["escaped"]["text"],
                     f"escaped source text that reads like a comment was lost: {cases['escaped']['text']!r}")
        checks.check("WBPIECE0WB" in cases["mark"]["text"] and cases["mark"]["math"] == 1,
                     f"source text like a mark changed the formulas: {cases['mark']}")
        checks.check(cases["mark"]["html"] == 1 and cases["mark"]["annotation"] == 1,
                     f"KaTeX's HTML or MathML did not survive DOMPurify: {cases['mark']}")
        checks.check(cases["inline"]["text"].strip() == "dk and more", f"inline comment: {cases['inline']['text']!r}")
        checks.check(cases["line"]["text"].strip() == "Page text", f"comment line: {cases['line']['text']!r}")
        checks.check(cases["backslash"]["text"].strip() == "ends in a backslash \\ next",
                     f"comment after an escaped backslash: {cases['backslash']['text']!r}")
        checks.check(cases["raw"]["scripts"] == 0
                     and "<img src=x onerror=alert(1)> and <script>alert(1)</script>" in cases["raw"]["text"],
                     f"raw HTML became elements or was lost: {cases['raw']}")
        # Inline formulas: a $ of source text stays text, and a formula sits against letters,
        # marks, a link and a hard line break.
        checks.check(cases["money"]["plain"].strip() == "It costs $5 for [math], or $7."
                     and cases["money"]["inlineMath"] == 1, f"a sum of money: {cases['money']}")
        # The writer's table, and a table in another form.
        table = cases["table"]
        checks.check(table["cells"] == 3 and table["rowspans"] == ["2"] and table["bold"] == 0
                     and table["inlineMath"] == 1 and table["breaks"] == 1
                     and table["hrefs"] == ['https://example.org/a%0Ab?q=1&r="s"']
                     and table["plain"].replace("\n", "") == "R&D <b> $5next [math]hereb",
                     f"the writer's table: {table}")
        checks.check(cases["foreign"]["cells"] == 0 and "<td onclick" in cases["foreign"]["text"],
                     f"a table in another form became elements: {cases['foreign']}")
        checks.check(cases["beside"]["plain"].strip() == "a[math]c, ([math]); [math]."
                     and cases["beside"]["inlineMath"] == 3, f"letters and marks beside: {cases['beside']}")
        checks.check(cases["link"]["links"] == 1 and cases["link"]["inlineMath"] == 2
                     and "https://example.org/a_b" in cases["link"]["plain"], f"a link in the line: {cases['link']}")
        checks.check(cases["hard"]["breaks"] == 1 and cases["hard"]["inlineMath"] == 2,
                     f"a hard line break: {cases['hard']}")
        checks.check(not errors, f"page errors: {errors}")
        browser.close()


def main() -> int:
    port = free_port()
    base = f"http://127.0.0.1:{port}"
    shipped_dir = tempfile.mkdtemp(prefix="llm-workbench-shipped-")
    shipped = Path(shipped_dir) / "settings.json"
    shipped.write_bytes((REPO_ROOT / "config" / "settings.json").read_bytes())
    server = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app",
         "--host", "127.0.0.1", "--port", str(port), "--log-level", "warning"],
        cwd=REPO_ROOT,
        env={**os.environ, "LLM_WORKBENCH_SETTINGS_FILE": str(shipped)},
    )
    checks = Checks()
    try:
        wait_for_server(port)
        verify(base, checks)
    finally:
        server.terminate()
        try:
            server.wait(timeout=10)
        except subprocess.TimeoutExpired:
            server.kill()
        shutil.rmtree(shipped_dir, ignore_errors=True)
    if checks.problems:
        print(f"\nPROBLEMS ({len(checks.problems)}):")
        for problem in checks.problems:
            print(f"  - {problem}")
        return 1
    print("\nOK: a late request does not replace a later one, nor does its slow poll hold it up,")
    print("    source text stays text, the writer's")
    print("    comments stay unseen, its display and inline formulas are set by KaTeX and survive")
    print("    DOMPurify, the writer's table is a table while a table in another form, an img and")
    print("    a script stay text, and only a PDF is shown and sent.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
