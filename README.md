# django-folder-sidebar

[![Tests](https://github.com/ArchiveBox/django-folder-sidebar/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/ArchiveBox/django-folder-sidebar/actions/workflows/tests.yml)
![Django 5.2+](https://img.shields.io/badge/Django-5.2%2B-0C4B33?logo=django&logoColor=white)
![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-306998?logo=python&logoColor=white)

📂 A few records fit in a list of links. With hundreds of permissions, an administrator might know they need to edit groups but have trouble finding the right permission. This sidebar loads one branch at a time and lets them search across branches while reading the current record.

Here the top level lists Django **models**, the kinds of records in the database. Opening **Groups** loads the actions that apply to groups. Selecting **Can change group** shows its name in code, `change_group`.

![Groups expanded with Can change group selected and its details alongside the tree](docs/images/folders.png)

```sh
uv add git+https://github.com/ArchiveBox/django-folder-sidebar.git
```

```mermaid
flowchart LR
    A["Expand a branch"] -->|parent| B["Django view"]
    C["Search"] -->|sidebar_q| B
    B -->|HTML and next cursor| D["Sidebar rows"]
```

Add `"django_folder_sidebar"` to `INSTALLED_APPS` in `settings.py`. Put this line next to your page’s main content, as in the [permissions template](tests/templates/permissions.html). The include loads the sidebar’s styles and scripts.

```django
{% include "django_folder_sidebar/folder_sidebar.html" %}
```

The [working example](tests/urls.py) uses two views, the functions that answer browser requests. The `index` view gives the template a heading (`sidebar_label`), home link (`library_root_url`), mode (`sidebar_mode`), search prompt (`sidebar_search_label`), data URL (`sidebar_url`) and first page of `sidebar_entries`.

Give each entry an `id` and `name`. Use `url` for a link and `selected` for the current record. For a tree, set `sidebar_tree_navigation=True`, mark branches with `has_children` and give each child its `parent_id` and `depth`. A search should include the parents of matching rows so readers can see where each result belongs.

![Searching for Can view finds permissions under each model while the selected group permission stays open](docs/images/models.png)

The `sidebar` view receives the mode (`sidebar`), search text (`sidebar_q`), branch (`parent`) or page position (`cursor`) as needed. Return JSON with `html` rendered from `django_folder_sidebar/sidebar_object_entries.html` and `next` set to the next cursor or an empty string at the end. Use `sidebar_next` for the initial cursor. Both views should only return records the user can access.

The example uses `sidebar_mode_items` to offer a second view. Switch to **Permissions** and search for `group` to see all four actions in a flat list.

![The Permissions view on a phone shows all four actions matching group](docs/images/search.png)

[Django’s JsonResponse guide](https://docs.djangoproject.com/en/5.2/ref/request-response/#jsonresponse-objects) covers the response format, and [ArchiveBox’s sidebar template](https://github.com/ArchiveBox/ArchiveBox/blob/dev/archivebox/templates/core/folder_sidebar.html) shows how to add controls to the tree. For storing and querying nested records, see [django-mptt on PyPI](https://pypi.org/project/django-mptt/) and [GitHub](https://github.com/django-mptt/django-mptt).
