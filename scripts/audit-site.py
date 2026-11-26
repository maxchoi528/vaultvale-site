#!/usr/bin/env python3
"""
Audits vaultvale-site across desktop (1440x900) and mobile (390x844),
generates crisp og-preview-1200x630.png from the live interactive sandbox,
and verifies zero console errors or horizontal overflow.
"""
import functools
import http.server
import socketserver
import threading
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

SITE_DIR = Path(__file__).resolve().parent.parent
SHOT_DIR = SITE_DIR / "audit-shots"


def start_server():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(SITE_DIR))
    server = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    t = threading.Thread(target=server.serve_forever, daemon=True)
    t.start()
    return server, port


def main():
    SHOT_DIR.mkdir(parents=True, exist_ok=True)
    server, port = start_server()
    base = f"http://127.0.0.1:{port}"
    errors = []

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # Desktop 1440x900
        dctx = browser.new_context(viewport={"width": 1440, "height": 900})
        dpage = dctx.new_page()
        dpage.on("pageerror", lambda e: errors.append(f"desktop pageerror: {e}"))
        dpage.on("console", lambda m: errors.append(f"desktop console.{m.type}: {m.text}") if m.type == "error" else None)
        dpage.goto(f"{base}/index.html", wait_until="networkidle")
        dpage.wait_for_selector("#vv-sb-canvas")
        dpage.wait_for_timeout(300)

        overflow_d = dpage.evaluate("() => document.documentElement.scrollWidth > document.documentElement.clientWidth")
        assert not overflow_d, "Desktop horizontal overflow detected"

        before_metrics = dpage.inner_text("#vv-sb-metrics")
        dpage.click("#vv-sb-write")
        after_metrics = dpage.inner_text("#vv-sb-metrics")
        assert before_metrics != after_metrics, "Write Daily Note button did not update metrics"

        dpage.screenshot(path=str(SHOT_DIR / "site-desktop-hero.png"))
        dpage.evaluate("window.scrollTo(0, 820)")
        dpage.wait_for_timeout(150)
        dpage.screenshot(path=str(SHOT_DIR / "site-desktop-lower.png"))

        # Capture 1200x630 OpenGraph preview from clean sandbox top
        octx = browser.new_context(viewport={"width": 1200, "height": 630})
        opage = octx.new_page()
        opage.goto(f"{base}/index.html", wait_until="networkidle")
        opage.wait_for_selector("#vv-sb-canvas")
        opage.select_option("#vv-sb-biome", "autumn")
        opage.click('#vv-sb-skies button:has-text("Dusk")')
        opage.evaluate("document.querySelector('.sandbox-shell').scrollIntoView({block: 'center'})")
        opage.wait_for_timeout(250)
        og_path = SITE_DIR / "assets" / "og-preview-1200x630.png"
        opage.screenshot(path=str(og_path))
        assert Image.open(og_path).size == (1200, 630)
        octx.close()
        dctx.close()

        # Mobile 390x844
        mctx = browser.new_context(viewport={"width": 390, "height": 844})
        mpage = mctx.new_page()
        mpage.on("pageerror", lambda e: errors.append(f"mobile pageerror: {e}"))
        mpage.on("console", lambda m: errors.append(f"mobile console.{m.type}: {m.text}") if m.type == "error" else None)
        mpage.goto(f"{base}/index.html", wait_until="networkidle")
        mpage.wait_for_selector("#vv-sb-canvas")
        mpage.wait_for_timeout(250)
        overflow_m = mpage.evaluate("() => document.documentElement.scrollWidth > document.documentElement.clientWidth")
        assert not overflow_m, "Mobile horizontal overflow detected"
        mpage.screenshot(path=str(SHOT_DIR / "site-mobile-hero.png"))
        mctx.close()

        browser.close()

    server.shutdown()
    assert not errors, f"Site errors detected: {errors}"
    print("SITE AUDIT PASSED: 1440px Desktop, 390px Mobile, Live Sandbox Interaction, and 1200x630 OG Preview verified.")


if __name__ == "__main__":
    main()
