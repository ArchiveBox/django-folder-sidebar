from csv import DictReader
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from django.http import Http404, JsonResponse
from django.shortcuts import render
from django.template.loader import render_to_string
from django.urls import path, reverse

# The public IANA directory pairs each city with its time zone.
# Keep a small selection offline for CI https://data.iana.org/time-zones/tzdb/zone1970.tab
with Path(__file__).with_name("cities.csv").open(encoding="utf-8") as source:
    cities = {row["city"]: row for row in DictReader(source)}


def entries(request, selected=None):
    tree = request.GET.get("sidebar", "countries") == "countries"
    parent = request.GET.get("parent")
    term = request.GET.get("sidebar_q", "").casefold()
    offset = int(request.GET.get("cursor", 0))
    matches = {
        city: row["country"]
        for city, row in cities.items()
        if (not parent or parent == row["country"]) and term in f"{city} {row['country']}".casefold()
    }

    def link(city):
        return {
            "id": city,
            "name": city,
            "parent_id": matches[city] if tree else "",
            "icon_symbol": "library-pages",
            "url": reverse("city", args=[city]) + ("" if tree else "?sidebar=cities"),
            "selected": city == selected,
        }

    # Small pages exercise both the country and city cursors.
    countries = tree and not parent
    records = sorted(set(matches.values())) if countries else sorted(matches)
    rows = []
    for item in records[offset : offset + 3]:
        if countries:
            rows.append({"id": item, "name": item, "has_children": True})
            if term:
                rows.extend(link(city) for city, country in matches.items() if country == item)
        else:
            rows.append(link(item))
    return {
        "sidebar_mode": "countries" if tree else "cities",
        "sidebar_label": "Countries" if tree else "Cities",
        "sidebar_tree_navigation": tree,
        "sidebar_entries": rows,
        "sidebar_next": str(offset + 3) if len(records) > offset + 3 else "",
    }


def sidebar(request, city=None):
    context = entries(request, city)
    html = render_to_string("django_folder_sidebar/sidebar_object_entries.html", context)
    return JsonResponse({"html": html, "next": context["sidebar_next"]})


def index(request, city=None):
    if city and city not in cities:
        raise Http404
    context = entries(request, city)
    context.update(
        library_root_url=reverse("index"),
        sidebar_root_query=f"sidebar={context['sidebar_mode']}",
        sidebar_url=reverse("sidebar", args=[city] if city else []),
        sidebar_query=request.GET.get("sidebar_q", ""),
        sidebar_search_label="Find cities",
        sidebar_active_scope=city,
        sidebar_mode_items=[
            {"mode": "countries", "label": "Countries", "icon": "library-folder", "query": "sidebar=countries"},
            {"mode": "cities", "label": "Cities", "icon": "library-pages", "query": "sidebar=cities"},
        ],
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
