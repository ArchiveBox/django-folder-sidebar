from csv import DictReader
from datetime import datetime
from pathlib import Path
from urllib.parse import urlencode
from zoneinfo import ZoneInfo

from django.http import Http404, QueryDict
from django.shortcuts import render
from django.urls import path, reverse

from django_folder_sidebar.views import SidebarPage, sidebar_navigation, sidebar_response

# The public IANA directory pairs each city with its time zone.
# Keep a small selection offline for CI https://data.iana.org/time-zones/tzdb/zone1970.tab
with Path(__file__).with_name("cities.csv").open(encoding="utf-8") as source:
    cities = {row["city"]: row for row in DictReader(source)}


modes = {
    "countries": ("Countries", "Find cities", "library-folder", ()),
    "cities": ("Cities", "Find cities", "library-pages", ()),
}
sorts = {"name": "A to Z", "reverse": "Z to A"}


def entries(request, selected=None):
    mode = request.GET.get("sidebar", "countries")
    tree = mode == "countries"
    sort = request.GET.get("sidebar_sort", "name")
    page = SidebarPage(request, mode, sort=sort)
    parent = page.parent
    term = page.term.casefold()
    offset = page.cursor[0] if page.cursor else 0
    matches = {
        city: row["country"]
        for city, row in cities.items()
        if (not parent or parent == row["country"]) and term in f"{city} {row['country']}".casefold()
    }

    def actions(country, city=None):
        query = {"sidebar": "cities", "sidebar_q": country}
        place = f"{city}, {country}" if city else country
        return [
            {
                "label": f"Show cities in {country}",
                "icon_symbol": "library-pages",
                "url": reverse("city", args=[city], query=query) if city else reverse("index", query=query),
            },
            {
                "label": "View on map",
                "icon_symbol": "library-globe",
                "url": "https://www.openstreetmap.org/search?" + urlencode({"query": place}),
            },
        ]

    def link(city):
        return {
            "id": city,
            "name": city,
            "parent_id": matches[city] if tree else "",
            "icon_symbol": "library-pages",
            "url": reverse("city", args=[city]) + ("" if tree else "?sidebar=cities"),
            "selected": city == selected,
            "actions": actions(matches[city], city),
        }

    # Small pages exercise both the country and city cursors.
    countries = tree and not parent
    records = sorted(set(matches.values()) if countries else matches, reverse=sort == "reverse")
    rows = []
    for item in records[offset : offset + 3]:
        if countries:
            rows.append({"id": item, "name": item, "has_children": True, "actions": actions(item)})
            if term:
                rows.extend(link(city) for city, country in matches.items() if country == item)
        else:
            rows.append(link(item))
    return {
        **sidebar_navigation(modes, mode, QueryDict(), sort=sort, sorts=sorts, sortable=modes, default="countries"),
        **page.context(rows, [offset + 3] if len(records) > offset + 3 else None),
        "sidebar_tree_navigation": tree,
    }


def sidebar(request, city=None):
    return sidebar_response(request, entries(request, city))


def index(request, city=None):
    if city and city not in cities:
        raise Http404
    context = entries(request, city)
    context.update(
        library_root_url=reverse("index"),
        sidebar_url=reverse("sidebar", args=[city] if city else []),
        sidebar_active_scope=city,
    )
    if city:
        context.update(cities[city])
        context["local_time"] = datetime.now(ZoneInfo(cities[city]["zone"])).strftime("%H:%M %Z")
    return render(request, "cities.html", context)


urlpatterns = [
    path("", index, name="index"),
    path("cities/<str:city>/", index, name="city"),
    path("sidebar/", sidebar, name="sidebar"),
    path("cities/<str:city>/sidebar/", sidebar, name="sidebar"),
]
