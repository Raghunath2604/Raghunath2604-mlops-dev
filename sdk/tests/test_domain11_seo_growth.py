"""Domain 11: SEO, Developer Growth & Legal Compliance regression tests (items 117-124)."""

import json
import re
from pathlib import Path

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"

CORE_PAGES = [
    "index.html",
    "docs.html",
    "benchmarks.html",
    "pricing.html",
    "demo.html",
    "blog.html",
    "about.html",
    "faq.html",
    "api-reference.html",
    "privacy.html",
    "terms.html",
    "refunds.html",
]


def test_unique_metadata_og_favicons_and_analytics():
    titles, descs = set(), set()
    for name in CORE_PAGES:
        html = (FRONTEND / name).read_text(encoding="utf-8")
        tm = re.search(r"<title>(.*?)</title>", html, re.S | re.I)
        dm = re.search(r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']*)', html, re.I)
        assert tm and dm, f"{name} missing title or description"
        title, desc = tm.group(1).strip(), dm.group(1).strip()
        assert title not in titles, f"Duplicate title on {name}"
        assert desc not in descs, f"Duplicate description on {name}"
        titles.add(title)
        descs.add(desc)
        assert "og:image" in html and "twitter:image" in html, f"{name} missing OG/Twitter card image"
        for tag in ("favicon.ico", "icon.svg", "apple-touch-icon.png", "site.webmanifest", "/analytics.js"):
            assert tag in html, f"{name} missing {tag}"


def test_og_cards_and_favicon_suite_exist():
    for asset in (
        "favicon.ico",
        "icon.svg",
        "apple-touch-icon.png",
        "icon-192.png",
        "icon-512.png",
        "og-image.png",
        "og-docs.png",
        "og-benchmarks.png",
        "og-pricing.png",
        "og-demo.png",
    ):
        p = FRONTEND / asset
        assert p.exists() and p.stat().st_size > 100, f"Missing or empty asset: {asset}"
    manifest = json.loads((FRONTEND / "site.webmanifest").read_text(encoding="utf-8"))
    assert manifest["name"] and len(manifest["icons"]) >= 3


def test_robots_sitemap_and_json_ld():
    robots = (FRONTEND / "robots.txt").read_text(encoding="utf-8")
    for path in ("/console/", "/api/", "/v1/", "/dashboard", "/admin"):
        assert f"Disallow: {path}" in robots
    sm = (FRONTEND / "sitemap.xml").read_text(encoding="utf-8")
    for route in ("/", "/docs", "/benchmarks", "/pricing", "/demo", "/blog", "/about", "/privacy", "/terms", "/refunds"):
        assert f"https://mlopsde.me{route}</loc>" in sm
    assert "/dashboard</loc>" not in sm and "/admin</loc>" not in sm

    idx = (FRONTEND / "index.html").read_text(encoding="utf-8")
    assert '"SoftwareApplication"' in idx and '"Organization"' in idx
    faq = (FRONTEND / "faq.html").read_text(encoding="utf-8")
    assert '"FAQPage"' in faq


def test_analytics_legal_dpdp_and_searchable_versioned_docs():
    analytics = (FRONTEND / "analytics.js").read_text(encoding="utf-8")
    for evt in ("landing_view", "install_copied", "signup", "first_node_connected", "first_deploy", "utm_source"):
        assert evt in analytics

    privacy = (FRONTEND / "privacy.html").read_text(encoding="utf-8")
    assert "DPDP" in privacy and "Data Fiduciary" in privacy and "cookie-banner" in privacy
    assert (FRONTEND / "terms.html").exists() and (FRONTEND / "refunds.html").exists()

    docs = (FRONTEND / "docs.html").read_text(encoding="utf-8")
    assert "docs-cmdk-modal" in docs and "docs-version-select" in docs and "/openapi.json" in docs

    spec = json.loads((FRONTEND / "openapi.json").read_text(encoding="utf-8"))
    assert spec["openapi"].startswith("3.") and "/deployments" in spec["paths"] and "/billing/plans" in spec["paths"]
