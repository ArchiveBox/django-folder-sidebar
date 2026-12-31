import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def test_folder_sidebar(live_server):
    screenshot_dir = os.environ.get("SCREENSHOT_DIR")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        # Desktop hides actions until hover. Capture the sidebar and clock
        # together without the unused space to the right of the clock.
        page = browser.new_page(viewport={"width": 1152, "height": 462})
        clock = {"x": 0, "y": 0, "width": 584, "height": 462}
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        assert page.goto(live_server.url).ok
        sidebar = page.get_by_role("navigation")
        expect(sidebar.get_by_role("button", name="United States", exact=True)).to_be_visible()
        toronto = page.get_by_role("link", name="Toronto")
        expect(toronto).to_have_count(0)
        page.get_by_role("button", name="Expand Canada").click()
        expect(page.get_by_role("link", name="Winnipeg")).to_be_visible()
        toronto.click()
        expect(page.get_by_text("America/Toronto")).to_be_visible()
        expect(toronto).to_be_visible()
        expect(toronto).to_have_attribute("aria-current", "page")
        expect(page.get_by_role("button", name="Collapse Canada")).to_be_visible()
        expect(page.get_by_role("link", name="Winnipeg")).to_be_visible()
        expect(sidebar.get_by_role("button", name="United States", exact=True)).to_be_visible()
        expect(sidebar.locator(".library-load-status")).to_be_hidden()
        toronto.hover()
        actions = sidebar.get_by_role("button", name="Actions for Toronto")
        expect(actions).to_be_visible()
        if screenshot_dir:
            page.screenshot(path=Path(screenshot_dir) / "folders.png", clip=clock)
        actions.click()
        menu = page.get_by_role("menu", name="Toronto")
        cities = menu.get_by_role("menuitem", name="Show cities in Canada")
        expect(cities).to_be_focused()
        cities.hover()
        expect(menu.get_by_role("menuitem", name="View on map")).to_have_attribute(
            "href", "https://www.openstreetmap.org/search?query=Toronto%2C+Canada"
        )
        if screenshot_dir:
            page.screenshot(path=Path(screenshot_dir) / "actions.png", clip=clock, animations="disabled")
        cities.click()
        expect(page.get_by_role("navigation", name="Cities")).to_be_visible()
        expect(sidebar.get_by_role("searchbox")).to_have_value("Canada")
        expect(sidebar.get_by_role("link", name="Winnipeg")).to_be_visible()
        expect(sidebar.get_by_role("link", name="Sydney")).to_have_count(0)
        expect(toronto).to_have_attribute("aria-current", "page")
        page.go_back()
        expect(toronto).to_be_visible()
        country = sidebar.get_by_role("button", name="Actions for Canada")
        country.press("ArrowDown")
        expect(page.get_by_role("menuitem", name="Show cities in Canada")).to_be_focused()
        page.keyboard.press("Escape")
        expect(country).to_be_focused()
        page.get_by_role("button", name="Canada", exact=True).click()
        expect(toronto).to_be_hidden()
        page.set_viewport_size({"width": 584, "height": 328})
        sidebar.get_by_role("button", name="Find cities").click()
        search = sidebar.get_by_role("searchbox")
        search.fill("San")
        expect(sidebar.get_by_role("link", name="Santiago")).to_be_visible()
        expect(sidebar.get_by_role("link", name="San Juan")).to_be_visible()
        expect(sidebar.get_by_role("link", name="Santarém")).to_be_visible()
        expect(toronto).to_have_count(0)
        if screenshot_dir:
            page.screenshot(path=Path(screenshot_dir) / "countries.png")
        search.fill("San Diego")
        expect(page.get_by_text("No matching countries.")).to_be_visible()
        search.press("Escape")
        expect(sidebar.get_by_role("button", name="Expand Canada")).to_be_visible()
        sidebar.get_by_role("button", name="Choose sidebar view").press("ArrowDown")
        expect(page.get_by_role("menuitem", name="Countries")).to_be_focused()
        page.keyboard.press("End")
        expect(page.get_by_role("menuitem", name="Cities")).to_be_focused()
        page.keyboard.press("Enter")
        expect(page.get_by_role("navigation", name="Cities")).to_be_visible()
        page.set_viewport_size({"width": 390, "height": 844})
        sidebar.get_by_role("button", name="Find cities").click()
        search.fill("Canada")
        expect(sidebar.get_by_role("link", name="Winnipeg")).to_be_visible()
        expect(sidebar.get_by_role("link", name="Sydney")).to_have_count(0)
        expect(sidebar.get_by_role("link", name="Toronto")).to_be_visible()
        expect(sidebar.locator(".folder-row")).to_have_count(4)
        assert page.locator("html").evaluate("root => root.scrollWidth <= root.clientWidth")
        if screenshot_dir:
            sidebar.screenshot(path=Path(screenshot_dir) / "search.png")
        search.press("Escape")
        sidebar.get_by_role("button", name="Sort cities").click()
        page.get_by_role("menuitemradio", name="Z to A").click()
        first = sidebar.locator(".folder-row").first
        expect(first.get_by_role("link")).to_have_text("Winnipeg")
        expect(first.get_by_role("button", name="Actions for Winnipeg")).to_be_visible()
        assert "sidebar_sort=reverse" in page.url
        sidebar.get_by_role("button", name="Hide cities").click()
        expect(sidebar.locator(".folder-tree")).to_be_hidden()
        sidebar.get_by_role("button", name="Show cities").click()
        expect(sidebar.locator(".folder-tree")).to_be_visible()
        page.set_viewport_size({"width": 1024, "height": 720})
        sidebar.get_by_role("button", name="Hide cities").click()
        expect(sidebar).to_be_hidden()
        page.get_by_role("button", name="Show cities").click()
        expect(sidebar).to_be_visible()
        assert not errors
        browser.close()
