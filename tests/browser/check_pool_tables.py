#!/usr/bin/env python
"""Run ./.venv/bin/python tests/browser/check_pool_tables.py with Playwright and Chromium.

The browser receives one fixture model per pool. No model server is needed.
"""
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

from check_plugin_registry import REPO_ROOT, free_port, wait_for_server


def verify(base: str) -> None:
    failures = []
    model = {"name": "layout-test", "runtime_state": "unloaded", "vram_estimate_mib": 1024}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(chromium_sandbox=True, executable_path=os.getenv("CHROMIUM_PATH"))
        for pool, columns in (("llm", 6), ("tts", 7), ("image", 7), ("video", 7)):
            page = browser.new_page()
            page.route("**/*", lambda route: (
                route.continue_() if route.request.url.startswith(base + "/") else route.abort()
            ))
            page.route("**/models/admin**", lambda route: route.fulfill(json={"models": [model]}))
            page.goto(f"{base}/#{pool}-pool-models")
            page.locator('.llm-pool-row[data-model="layout-test"]').wait_for(timeout=10000)
            for width in (1440, 1000):
                page.set_viewport_size({"width": width, "height": 900})
                for selector in (".llm-pool-table-header", ".llm-pool-row"):
                    grid = page.locator(selector).evaluate("""
                        element => {
                            const style = getComputedStyle(element);
                            return [element.children.length, style.gridTemplateColumns.split(' ').length,
                                    style.gridTemplateRows.split(' ').length];
                        }
                    """)
                    if grid != [columns, columns, 1]:
                        failures.append(f"{pool} {width}px {selector} has {grid} (cells, columns, rows)")
            page.close()
        browser.close()
    if failures:
        raise AssertionError("\n".join(failures))


if __name__ == "__main__":
    port = free_port()
    with tempfile.TemporaryDirectory() as tmp:
        settings = Path(tmp) / "settings.json"
        settings.write_bytes((REPO_ROOT / "config/settings.json").read_bytes())
        with subprocess.Popen(
            [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1",
             "--port", str(port), "--log-level", "warning"],
            cwd=REPO_ROOT,
            env={**os.environ, "LLM_WORKBENCH_SETTINGS_FILE": str(settings)},
        ) as server:
            try:
                wait_for_server(port)
                verify(f"http://127.0.0.1:{port}")
            finally:
                server.terminate()
    print("LLM, TTS, Image and Video Pool headers and rows fit at 1440px and 1000px.")
