# django-folder-sidebar

[![Tests](https://github.com/ArchiveBox/django-folder-sidebar/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/ArchiveBox/django-folder-sidebar/actions/workflows/tests.yml)
![Django 5.2+](https://img.shields.io/badge/Django-5.2%2B-0C4B33?logo=django&logoColor=white)
![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-306998?logo=python&logoColor=white)

📂 **Browse records beside the page you’re reading.** Use a searchable sidebar for folders, a directory of places or a list of documents. Search and expand branches while the current record stays open.

- **Switch views.** Browse cities by country or in a flat alphabetical list. Choose which views support sorting.
- **Open the actions menu (…)** on a row with a mouse, keyboard or touch. Link to a filtered list or another page for that record.
- **Load large collections gradually.** Fetch one branch or page at a time. The browser remembers expanded branches and whether the desktop sidebar is open.
- **Organize folders.** Add creation links, inline renaming and desktop drag and drop with your app’s views for saving changes.

![Toronto’s actions menu with Show cities in Canada and View on map](https://raw.githubusercontent.com/ArchiveBox/django-folder-sidebar/main/docs/images/actions.png)

1. **Install**

   ```sh
   uv add git+https://github.com/ArchiveBox/django-folder-sidebar.git
   ```

2. **`settings.py`**

   ```python
   INSTALLED_APPS += ["django_folder_sidebar"]
   ```

3. **`templates/index.html` · [page layout](https://github.com/ArchiveBox/django-folder-sidebar/blob/main/tests/templates/cities.html)**

   ```django
   {% include "django_folder_sidebar/folder_sidebar.html" %}
   <main>{% block content %}{% endblock %}</main>
   ```

4. **`views.py` · public Django flat pages · [tree example](https://github.com/ArchiveBox/django-folder-sidebar/blob/main/tests/urls.py)**

   ```python
   from django.contrib.flatpages.models import FlatPage
   from django.contrib.sites.shortcuts import get_current_site
   from django.shortcuts import render
   from django_folder_sidebar.views import sidebar_response
   from django.urls import reverse


   def entries(request):
       pages = FlatPage.objects.filter(
           sites=get_current_site(request),
           registration_required=False,
           title__icontains=request.GET.get("sidebar_q", ""),
       )
       return [{"id": p.pk, "name": p.title, "url": p.url} for p in pages]


   def index(request):
       return render(
           request,
           "index.html",
           {
               "sidebar_label": "Pages",
               "sidebar_mode": "pages",
               "library_root_url": reverse("index"),
               "sidebar_search_label": "Find pages",
               "sidebar_url": reverse("sidebar"),
               "sidebar_entries": entries(request),
           },
       )


   def sidebar(request):
       return sidebar_response(request, {"sidebar_entries": entries(request)})
   ```

5. **`urls.py`**

   ```python
   from django.urls import path
   from . import views

   urlpatterns = [
       path("", views.index, name="index"),
       path("sidebar/", views.sidebar, name="sidebar"),
   ]
   ```

In the [world clock example](https://github.com/ArchiveBox/django-folder-sidebar/blob/main/tests/urls.py), a city links to its local time. Each row can also offer a menu of related destinations.

```python
{
    "id": "Toronto",
    "name": "Toronto",
    "parent_id": "Canada",
    "url": reverse("city", args=["Toronto"]),
    "actions": [
        {"label": "Show cities in Canada",
         "url": reverse("index", query={"sidebar": "cities", "sidebar_q": "Canada"})},
        {"label": "View on map", "icon_symbol": "library-globe",
         "url": "https://www.openstreetmap.org/search?query=Toronto%2C+Canada"},
    ],
}
```

- `sidebar_sorts` maps sort keys to menu labels. The active key is `sidebar_sort`. [The view example](https://github.com/ArchiveBox/django-folder-sidebar/blob/main/tests/urls.py) uses `SidebarPage` to sign each cursor for the current sort, search and parent.
- `sidebar_mode_items` offers multiple views. Each entry’s `selected` flag marks the current record.
- With `sidebar_tree_navigation=True`, branches have `has_children` and children carry `parent_id` and `depth`. Tree searches include matching rows and their ancestors.

![Search results for San grouped under Argentina, Brazil and Chile while Toronto stays open](https://raw.githubusercontent.com/ArchiveBox/django-folder-sidebar/main/docs/images/countries.png)

- [The Django view](https://github.com/ArchiveBox/ArchiveBox/blob/dev/archivebox/core/sidebar.py) receives the mode (`sidebar`), search text (`sidebar_q`), parent ID (`parent`) or page position (`cursor`).
- `sidebar_next` holds the first page’s cursor. Later responses return the next cursor in `next`, or an empty string at the end.

![The Cities view on a phone shows Edmonton, Toronto, Vancouver and Winnipeg](https://raw.githubusercontent.com/ArchiveBox/django-folder-sidebar/main/docs/images/search.png)

[Django JsonResponse](https://docs.djangoproject.com/en/5.2/ref/request-response/#jsonresponse-objects) · django-mptt ([PyPI](https://pypi.org/project/django-mptt/), [GitHub](https://github.com/django-mptt/django-mptt))

## API Reference

[`django_folder_sidebar/folder_sidebar.html`](#django_folder_sidebarfolder_sidebarhtml) · [`sidebar_object_entries.html`](#sidebar_object_entrieshtml) · [`sidebar_url`](#sidebar_url) · [`SidebarPage`](#sidebarpage) · [`sidebar_response`](#sidebar_response)

### `django_folder_sidebar/folder_sidebar.html`

Include the [sidebar](https://github.com/ArchiveBox/django-folder-sidebar/blob/main/django_folder_sidebar/templates/django_folder_sidebar/folder_sidebar.html) beside the page content.
Pass `sidebar_label`, `sidebar_mode`, `library_root_url` and `sidebar_entries`. Each row has an `id`, `name` and optional `url`.
- **New records** · Give `sidebar_add_actions` a list of links. Set `sidebar_add_label` to collect them under one **+** button and group consecutive entries by `family`.
- **Custom controls** · Extend the template to fill `mode_actions`, `current`, `create`, `menus` or `footer`.
- **Rename in place** · [Connect `FolderSidebar.initializeRename`](https://github.com/ArchiveBox/ArchiveBox/blob/dev/archivebox/templates/static/library/folders.js#L494) to the form that saves folder names.
- **Drag and drop** · [Connect `FolderSidebar.initializeDragging`](https://github.com/ArchiveBox/ArchiveBox/blob/dev/archivebox/templates/static/library/folders.js#L686) to move a folder before, after or inside another folder. Supply `moveRows` to handle records dropped on a folder.

### `sidebar_object_entries.html`

Set `sidebar_entries_template` to replace the [rows](https://github.com/ArchiveBox/django-folder-sidebar/blob/main/django_folder_sidebar/templates/django_folder_sidebar/sidebar_object_entries.html).
Use the same template in [`sidebar_response`](#sidebar_response) so loaded rows match the first page. An entry’s `icon_url` supplies an image, or `icon_symbol` selects an SVG icon.

Set [`entry.actions`](https://github.com/ArchiveBox/django-folder-sidebar/blob/main/tests/urls.py) to a list of links with `label`, `url` and an optional `icon_symbol`. The **…** button appears on hover or keyboard focus and stays visible on small screens.

![Hovering over Toronto reveals its actions button](https://raw.githubusercontent.com/ArchiveBox/django-folder-sidebar/main/docs/images/folders.png)

### `sidebar_url`

Point this at a [GET view](https://github.com/ArchiveBox/django-folder-sidebar/blob/main/tests/urls.py) that returns the rows the current user can see.
The browser sends `sidebar` and `sidebar_q`, adding `parent` for a branch or `cursor` for the next page.
It remembers expanded branches and the desktop panel's visibility in local storage.

### `SidebarPage`

[`from django_folder_sidebar.views import SidebarPage`](https://github.com/ArchiveBox/django-folder-sidebar/blob/main/django_folder_sidebar/views.py#L57)

Create one per request in a view that loads sidebar rows a page at a time.

Read `term`, `parent` and `cursor` to select rows. The browser passes the last page's signed cursor back
to continue the same search in the same branch. Call [`SidebarPage.context`](#sidebarpagecontext) with the results.

`SidebarPage(request, mode, *, sort=None, public=False)`

#### `SidebarPage.context`

Build template data for the current page from rows with an `id` and a `name`.

Pass the position for the next page as `next_key`. This method signs it and puts it in `sidebar_next`
for [`sidebar_response`](#sidebar_response). Leave it empty on the last page.

`context(entries, next_key=None, *, folders=())`

#### `SidebarPage.folders`

Load a branch from a queryset with `parent`, `position` and `name` fields, using this request's search and cursor.

Return the rows, a lookup by ID and the next page key. Pass the selected ID to keep its branch visible.
When you supply a preloaded `folder_tree`, the method marks which children are already on the page.

For a folder list, load the selected branch even when the selected item would usually appear on a later page.

```python
from django_folder_sidebar.views import SidebarPage

page = SidebarPage(request, "folders")
rows, by_id, next_key = page.folders(visible_folders, selected=current_folder.pk, limit=50)
```

### `sidebar_response`

[`from django_folder_sidebar.views import sidebar_response`](https://github.com/ArchiveBox/django-folder-sidebar/blob/main/django_folder_sidebar/views.py#L211)

Return this JSON response from the view at `sidebar_url` when the browser searches, expands a branch or loads more rows.

Supply the same `sidebar_entries` as on the first page. The browser uses the returned HTML to update the sidebar
and the `next` cursor to request more rows.

To keep custom rows consistent, pass the same `template_name` for paging and search.

```python
response = sidebar_response(request, context, template_name="folders/rows.html")
```
