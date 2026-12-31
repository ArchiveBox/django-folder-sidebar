# django-folder-sidebar

[![Tests](https://github.com/ArchiveBox/django-folder-sidebar/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/ArchiveBox/django-folder-sidebar/actions/workflows/tests.yml)
![Django 5.2+](https://img.shields.io/badge/Django-5.2%2B-0C4B33?logo=django&logoColor=white)
![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-306998?logo=python&logoColor=white)

📂 Add a searchable sidebar to a Django page. Users can browse a tree, switch to a flat list or search across branches while keeping the current record open. Large collections load one branch or page at a time, and the browser remembers expanded branches.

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

```mermaid
flowchart LR
    A["Expand a branch"] -->|parent| B["Django view"]
    C["Search"] -->|sidebar_q| B
    B -->|HTML and next cursor| D["Sidebar rows"]
```

- `sidebar_sorts` maps sort keys to menu labels. The active key is `sidebar_sort`. [The view example](https://github.com/ArchiveBox/django-folder-sidebar/blob/main/tests/urls.py) uses `SidebarPage` to sign each cursor for the current sort, search and parent.
- `sidebar_mode_items` offers multiple views. Each entry’s `selected` flag marks the current record.
- With `sidebar_tree_navigation=True`, branches have `has_children` and children carry `parent_id` and `depth`. Tree searches include matching rows and their ancestors.

![Searching for San groups matching cities under Argentina, Brazil and Chile while Toronto stays open](https://raw.githubusercontent.com/ArchiveBox/django-folder-sidebar/main/docs/images/countries.png)

- Requests include the mode (`sidebar`), search text (`sidebar_q`), parent ID (`parent`) or page position (`cursor`).
- `sidebar_next` holds the first page’s cursor. Later responses return the next cursor in `next`, or an empty string at the end.

![The Cities view on a phone shows Edmonton, Toronto, Vancouver and Winnipeg](https://raw.githubusercontent.com/ArchiveBox/django-folder-sidebar/main/docs/images/search.png)

[Django JsonResponse](https://docs.djangoproject.com/en/5.2/ref/request-response/#jsonresponse-objects) · django-mptt ([PyPI](https://pypi.org/project/django-mptt/), [GitHub](https://github.com/django-mptt/django-mptt))

## API Reference

[`django_folder_sidebar/folder_sidebar.html`](#django_folder_sidebarfolder_sidebarhtml) · [`sidebar_object_entries.html`](#sidebar_object_entrieshtml) · [`sidebar_url`](#sidebar_url) · [`SidebarPage`](#sidebarpage) · [`sidebar_response`](#sidebar_response)

### `django_folder_sidebar/folder_sidebar.html`

Include the [sidebar](https://github.com/ArchiveBox/django-folder-sidebar/blob/main/django_folder_sidebar/templates/django_folder_sidebar/folder_sidebar.html) beside the page content.
Pass `sidebar_label`, `sidebar_mode`, `library_root_url` and `sidebar_entries`. Each row has an `id`, `name` and optional `url`.
Extend the template to fill `mode_actions`, `current`, `create`, `menus` or `footer`.

### `sidebar_object_entries.html`

Set `sidebar_entries_template` to replace the [rows](https://github.com/ArchiveBox/django-folder-sidebar/blob/main/django_folder_sidebar/templates/django_folder_sidebar/sidebar_object_entries.html).
Use the same template in [`sidebar_response`](#sidebar_response) so loaded rows match the first page.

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

```python
folders(
    queryset, *, folder_tree=None, selected=None, matches=None, limit=100,
    initial_limit=50,
)
```

### `sidebar_response`

[`from django_folder_sidebar.views import sidebar_response`](https://github.com/ArchiveBox/django-folder-sidebar/blob/main/django_folder_sidebar/views.py#L211)

Return this JSON response from the view at `sidebar_url` when the browser searches, expands a branch or loads more rows.

Supply the same `sidebar_entries` as on the first page. The browser uses the returned HTML to update the sidebar
and the `next` cursor to request more rows.

```python
sidebar_response(
    request,
    context,
    template_name="django_folder_sidebar/sidebar_object_entries.html",
    **extra,
)
```
