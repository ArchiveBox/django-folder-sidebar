# django-folder-sidebar

[![Tests](https://github.com/ArchiveBox/django-folder-sidebar/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/ArchiveBox/django-folder-sidebar/actions/workflows/tests.yml)
![Django 5.2+](https://img.shields.io/badge/Django-5.2%2B-0C4B33?logo=django&logoColor=white)
![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-306998?logo=python&logoColor=white)

📂 Before scheduling a call with someone in Toronto, you want to check the local time. For a few cities, a list of links works well. As the list grows, this sidebar lets you browse by country or search across countries while keeping the current city in view.

Open **Canada** to load its cities. Choose **Toronto** to see the local time and time zone. The sidebar remembers which branches you opened as you move between cities.

![Toronto selected under Canada with the local time and America/Toronto time zone visible](docs/images/folders.png)

```sh
uv add git+https://github.com/ArchiveBox/django-folder-sidebar.git
```

```mermaid
flowchart LR
    A["Expand a branch"] -->|parent| B["Django view"]
    C["Search"] -->|sidebar_q| B
    B -->|HTML and next cursor| D["Sidebar rows"]
```

Add `"django_folder_sidebar"` to `INSTALLED_APPS` in `settings.py`. Put this line next to your page’s main content, as in the [world clock template](tests/templates/cities.html). The include loads the sidebar’s styles and scripts.

```django
{% include "django_folder_sidebar/folder_sidebar.html" %}
```

The [working example](tests/urls.py) uses two views, the functions that answer browser requests. The `index` view gives the template a heading (`sidebar_label`), home link (`library_root_url`), mode (`sidebar_mode`), search prompt (`sidebar_search_label`), data URL (`sidebar_url`) and first page of `sidebar_entries`.

Give each entry an `id` and `name`. Use `url` for a link and `selected` for the current record. For a tree, set `sidebar_tree_navigation=True`, mark branches with `has_children` and give each child its `parent_id` and `depth`. A search should include the parents of matching rows so readers can see where each result belongs.

![Searching for San groups matching cities under Argentina, Brazil and Chile while Toronto stays open](docs/images/countries.png)

The `sidebar` view receives the mode (`sidebar`), search text (`sidebar_q`), branch (`parent`) or page position (`cursor`) as needed. Return JSON with `html` rendered from `django_folder_sidebar/sidebar_object_entries.html` and `next` set to the next cursor or an empty string at the end. Use `sidebar_next` for the initial cursor. Both views should only return records the user can access.

The example uses `sidebar_mode_items` to offer a second view. Switch to **Cities** and search for `Canada` to see the matching cities in a flat list.

![The Cities view on a phone shows Edmonton, Toronto, Vancouver and Winnipeg](docs/images/search.png)

[Django’s JsonResponse guide](https://docs.djangoproject.com/en/5.2/ref/request-response/#jsonresponse-objects) covers the response format, and [ArchiveBox’s sidebar template](https://github.com/ArchiveBox/ArchiveBox/blob/dev/archivebox/templates/core/folder_sidebar.html) shows how to add controls to the tree. For storing and querying nested records, see [django-mptt on PyPI](https://pypi.org/project/django-mptt/) and [GitHub](https://github.com/django-mptt/django-mptt).
