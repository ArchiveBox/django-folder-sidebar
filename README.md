# django-folder-sidebar

[![Tests](https://github.com/ArchiveBox/django-folder-sidebar/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/ArchiveBox/django-folder-sidebar/actions/workflows/tests.yml)
![Django 5.2+](https://img.shields.io/badge/Django-5.2%2B-0C4B33?logo=django&logoColor=white)
![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-306998?logo=python&logoColor=white)

📂 Browse a hierarchy of Django records, switch views and search the sidebar. Branches load on demand and remember which rows you opened.

![Django permissions grouped by model with the Groups branch open](docs/images/folders.png)

```sh
uv add git+https://github.com/ArchiveBox/django-folder-sidebar.git
```

```mermaid
flowchart LR
    A["Expand a branch"] -->|parent| B["Django view"]
    C["Search"] -->|sidebar_q| B
    B -->|HTML and next cursor| D["Sidebar rows"]
```

Add `"django_folder_sidebar"` to `INSTALLED_APPS`. Include the sidebar once in a page served with Django static files.

```django
{% include "django_folder_sidebar/folder_sidebar.html" %}
```

Pass `sidebar_label`, `library_root_url`, `sidebar_mode`, `sidebar_search_label`, `sidebar_url` and the first page of `sidebar_entries` in the template context. Each entry has an `id` and `name`. Set `url` for links and `selected` for the current page. For a tree, set `sidebar_tree_navigation=True`, mark branches with `has_children` and give each child its `parent_id` and `depth`.

The sidebar sends `sidebar`, `sidebar_q`, `parent` and `cursor` to your view as needed. Return JSON with `html` rendered from `django_folder_sidebar/sidebar_object_entries.html` and `next` set to the next cursor or an empty string. Use `sidebar_next` for the initial cursor. Include matching rows and their ancestors in tree searches.

![Filtering the permissions view by group](docs/images/search.png)

The [working views](tests/urls.py) use `sidebar_mode_items` to switch between Django content types and a flat permissions list. Your views choose which records the user can access.
