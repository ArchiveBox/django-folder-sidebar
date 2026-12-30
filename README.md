# django-folder-sidebar

[![Tests](https://github.com/ArchiveBox/django-folder-sidebar/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/ArchiveBox/django-folder-sidebar/actions/workflows/tests.yml)
![Django 5.2+](https://img.shields.io/badge/Django-5.2%2B-0C4B33?logo=django&logoColor=white)
![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-306998?logo=python&logoColor=white)

📂 Add a searchable sidebar to a Django page. Users can browse a tree, switch to a flat list or search across branches while keeping the current record open. Large collections load one branch or page at a time, and the browser remembers expanded branches.

![Toronto selected under Canada with the local time and America/Toronto time zone visible](docs/images/folders.png)

1. **Install**

   ```sh
   uv add git+https://github.com/ArchiveBox/django-folder-sidebar.git
   ```

2. **`settings.py`**

   ```python
   INSTALLED_APPS += ["django_folder_sidebar"]
   ```

3. **`templates/index.html` · [page layout](tests/templates/cities.html)**

   ```django
   {% include "django_folder_sidebar/folder_sidebar.html" %}
   ```

4. **`views.py` · public Django flat pages · [tree example](tests/urls.py)**

   ```python
   from django.contrib.flatpages.models import FlatPage
   from django.contrib.sites.shortcuts import get_current_site
   from django.http import JsonResponse
   from django.shortcuts import render
   from django.template.loader import render_to_string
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
       html = render_to_string(
           "django_folder_sidebar/sidebar_object_entries.html",
           {"sidebar_entries": entries(request)},
       )
       return JsonResponse({"html": html, "next": ""})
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

- `sidebar_mode_items` offers multiple views. Each entry’s `selected` flag marks the current record.
- With `sidebar_tree_navigation=True`, branches have `has_children` and children carry `parent_id` and `depth`. Tree searches include matching rows and their ancestors.

![Searching for San groups matching cities under Argentina, Brazil and Chile while Toronto stays open](docs/images/countries.png)

- Requests include the mode (`sidebar`), search text (`sidebar_q`), parent ID (`parent`) or page position (`cursor`).
- `sidebar_next` holds the first page’s cursor. Later responses return the next cursor in `next`, or an empty string at the end.

![The Cities view on a phone shows Edmonton, Toronto, Vancouver and Winnipeg](docs/images/search.png)

[Django JsonResponse](https://docs.djangoproject.com/en/5.2/ref/request-response/#jsonresponse-objects) · [ArchiveBox sidebar](https://github.com/ArchiveBox/ArchiveBox/blob/dev/archivebox/templates/core/folder_sidebar.html) · django-mptt ([PyPI](https://pypi.org/project/django-mptt/), [GitHub](https://github.com/django-mptt/django-mptt))
