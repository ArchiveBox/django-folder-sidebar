from django.contrib.auth.models import Permission
from django.contrib.contenttypes.models import ContentType
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, render
from django.template.loader import render_to_string
from django.urls import path, reverse


def entries(request, selected=None):
    models = request.GET.get("sidebar", "models") == "models"
    parent = request.GET.get("parent")
    term = request.GET.get("sidebar_q", "")
    offset = int(request.GET.get("cursor", 0))
    permissions = Permission.objects.filter(name__icontains=term).order_by("name")
    if parent:
        permissions = permissions.filter(content_type_id=parent)

    def link(permission):
        return {
            "id": f"permission-{permission.pk}",
            "name": permission.name,
            "parent_id": permission.content_type_id if models else "",
            "icon_symbol": "library-pages",
            "url": reverse("permission", args=[permission.pk]) + ("?sidebar=permissions" if not models else ""),
            "selected": permission.pk == selected,
        }

    if models and not parent:
        records = ContentType.objects.filter(pk__in=permissions.values("content_type_id")).order_by("model")
    else:
        records = permissions
    # Small pages exercise both the root and child cursors on Django's built-in permissions.
    page = list(records[offset : offset + 4])
    rows = []
    for item in page[:3]:
        if isinstance(item, Permission):
            rows.append(link(item))
        else:
            rows.append({"id": item.pk, "name": item.model_class()._meta.verbose_name_plural.capitalize(), "has_children": True})
            if term:
                rows.extend(link(p) for p in permissions.filter(content_type=item))
    return {
        "sidebar_mode": "models" if models else "permissions",
        "sidebar_label": "Models" if models else "Permissions",
        "sidebar_tree_navigation": models,
        "sidebar_entries": rows,
        "sidebar_next": str(offset + 3) if len(page) > 3 else "",
    }


def sidebar(request, pk=None):
    context = entries(request, pk)
    html = render_to_string("django_folder_sidebar/sidebar_object_entries.html", context)
    return JsonResponse({"html": html, "next": context["sidebar_next"]})


def index(request, pk=None):
    permission = get_object_or_404(Permission, pk=pk) if pk else None
    context = entries(request, pk)
    context.update(
        library_root_url=reverse("index"),
        sidebar_root_query=f"sidebar={context['sidebar_mode']}",
        sidebar_url=reverse("sidebar", args=[pk] if pk else []),
        sidebar_query=request.GET.get("sidebar_q", ""),
        sidebar_search_label="Find permissions",
        sidebar_active_scope=permission,
        sidebar_mode_items=[
            {"mode": "models", "label": "Models", "icon": "library-folder", "query": "sidebar=models"},
            {"mode": "permissions", "label": "Permissions", "icon": "library-pages", "query": "sidebar=permissions"},
        ],
        permission=permission,
    )
    return render(request, "permissions.html", context)


urlpatterns = [
    path("", index, name="index"),
    path("permissions/<int:pk>/", index, name="permission"),
    path("sidebar/", sidebar, name="sidebar"),
    path("permissions/<int:pk>/sidebar/", sidebar, name="sidebar"),
]
