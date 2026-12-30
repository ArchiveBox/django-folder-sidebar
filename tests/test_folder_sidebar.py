import os
from pathlib import Path

from django.contrib.auth.models import Permission
from playwright.sync_api import expect, sync_playwright


def test_folder_sidebar(live_server):
    screenshot_dir = os.environ.get("SCREENSHOT_DIR")
    group = Permission.objects.get(codename="change_group")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={"width": 564, "height": 426})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        assert page.goto(live_server.url).ok
        sidebar = page.get_by_role("navigation")
        expect(sidebar.get_by_role("button", name="Users", exact=True)).to_be_visible()
        change = page.get_by_role("link", name=group.name)
        expect(change).to_have_count(0)
        page.get_by_role("button", name="Expand Groups").click()
        expect(page.get_by_role("link", name="Can view group")).to_be_visible()
        change.click()
        expect(page.get_by_text(group.codename)).to_be_visible()
        expect(change).to_be_visible()
        expect(change).to_have_attribute("aria-current", "page")
        expect(page.get_by_role("button", name="Collapse Groups")).to_be_visible()
        expect(page.get_by_role("link", name="Can view group")).to_be_visible()
        expect(sidebar.get_by_role("button", name="Users", exact=True)).to_be_visible()
        expect(sidebar.locator(".library-load-status")).to_be_hidden()
        page.mouse.move(400, 300)
        if screenshot_dir:
            page.screenshot(path=Path(screenshot_dir) / "folders.png")
        page.get_by_role("button", name="Groups", exact=True).click()
        expect(change).to_be_hidden()
        page.set_viewport_size({"width": 564, "height": 520})
        sidebar.get_by_role("button", name="Find permissions").click()
        search = sidebar.get_by_role("searchbox")
        search.fill("Can view")
        expect(sidebar.get_by_role("link", name="Can view user")).to_be_visible()
        expect(sidebar.get_by_role("link", name="Can view group")).to_be_visible()
        expect(change).to_have_count(0)
        if screenshot_dir:
            page.screenshot(path=Path(screenshot_dir) / "models.png")
        search.fill("Can view sessions")
        expect(page.get_by_text("No matching models.")).to_be_visible()
        search.press("Escape")
        expect(sidebar.get_by_role("button", name="Expand Groups")).to_be_visible()
        sidebar.get_by_role("button", name="Choose sidebar view").press("ArrowDown")
        expect(page.get_by_role("menuitem", name="Models")).to_be_focused()
        page.keyboard.press("End")
        expect(page.get_by_role("menuitem", name="Permissions")).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.get_by_role("navigation", name="Permissions")).to_be_visible()
        page.set_viewport_size({"width": 390, "height": 844})
        sidebar.get_by_role("button", name="Find permissions").click()
        search.fill("group")
        expect(sidebar.get_by_role("link", name="Can view group")).to_be_visible()
        expect(sidebar.get_by_role("link", name="Can add user")).to_have_count(0)
        expect(sidebar.get_by_role("link", name="Can change group")).to_be_visible()
        expect(sidebar.locator(".folder-row")).to_have_count(4)
        assert page.locator("html").evaluate("root => root.scrollWidth <= root.clientWidth")
        if screenshot_dir:
            sidebar.screenshot(path=Path(screenshot_dir) / "search.png")
        assert not errors
        browser.close()
