"""Query parameters, branch loading and HTML responses for folder sidebars."""

from collections import defaultdict, deque

from django.core import signing
from django.core.exceptions import ValidationError
from django.db.models import Exists, OuterRef, Q
from django.http import JsonResponse
from django.template.loader import render_to_string


def sidebar_navigation(modes, mode, filters, *, sort, sorts, sortable, default="folders"):
    """Return template values for switching sidebar views and clearing a selection while keeping unrelated filters.

    Map each view name in `modes` to `(label, search_label, icon, filter_keys)`. Pass a Django `QueryDict` as `filters`
    and list the views that support sorting in `sortable`.
    """
    label, search_label, icon, active_scopes = modes[mode]
    default_sort = next(iter(sorts), None)
    mode_filters = filters.copy()
    # Two views can share a scope. Count it only once when clearing the selected row.
    selected = list(dict.fromkeys(scope for _, _, _, scopes in modes.values() for scope in scopes if filters.get(scope)))
    if len(selected) == 1 and selected[0] in active_scopes:
        mode_filters.pop(selected[0], None)

    mode_items = []
    for option, (item_label, _, item_icon, _) in modes.items():
        query = mode_filters.copy()
        if option != default:
            query["sidebar"] = option
        if option in sortable and sort != default_sort:
            query["sidebar_sort"] = sort
        mode_items.append(
            {"mode": option, "label": item_label, "icon": item_icon, "query": query.urlencode(), "sortable": option in sortable}
        )

    root_filters = filters.copy()
    for scope in active_scopes:
        root_filters.pop(scope, None)
    if mode != default:
        root_filters["sidebar"] = mode
    if mode in sortable and sort != default_sort:
        root_filters["sidebar_sort"] = sort

    return {
        "sidebar_mode_items": mode_items,
        "sidebar_mode": mode,
        "sidebar_sort": sort,
        "sidebar_sorts": sorts if mode in sortable else {},
        "sidebar_label": label,
        "sidebar_search_label": search_label,
        "sidebar_object_icon": icon,
        "sidebar_active_scope": bool(selected),
        "sidebar_root_query": root_filters.urlencode(),
    }


class SidebarPage:
    """Create one per request in a view that loads sidebar rows a page at a time.

    Read `term`, `parent` and `cursor` to select rows. The browser passes the last page's signed cursor back
    to continue the same search in the same branch. Call `SidebarPage.context` with the results.
    """

    def __init__(self, request, mode, *, sort=None, public=False):
        self.mode = mode
        self.term = request.GET.get("sidebar_q", "").strip()[:253]
        self.parent = request.GET.get("parent", "")
        self.scope = [mode, self.term, self.parent]
        if sort:
            self.scope += [sort, public]
        self.cursor = None
        if token := request.GET.get("cursor"):
            cursor = signing.loads(token, salt="library-sidebar")
            if cursor[: len(self.scope)] != self.scope:
                raise ValueError("Cursor does not match this sidebar query")
            self.cursor = cursor[len(self.scope) :]

    def context(self, entries, next_key=None, *, folders=()):
        """Build template data for the current page from rows with an `id` and a `name`.

        Pass the position for the next page as `next_key`. This method signs it and puts it in `sidebar_next`
        for `sidebar_response`. Leave it empty on the last page.
        """
        return {
            "sidebar_query": self.term,
            "sidebar_entries": entries,
            "sidebar_folder_tree": folders,
            "sidebar_next": signing.dumps([*self.scope, *next_key], salt="library-sidebar", compress=True) if next_key else "",
        }

    def folders(self, queryset, *, folder_tree=None, selected=None, matches=None, limit=100, initial_limit=50):
        """Load a branch from a queryset with `parent`, `position` and `name` fields, using this request's search and cursor.

        Return the rows, a lookup by ID and the next page key. Pass the selected ID to keep its branch visible.
        A preloaded `folder_tree` identifies which children are already on the page.

        ```python
        from django_folder_sidebar.views import SidebarPage

        page = SidebarPage(request, "folders")
        rows, by_id, next_key = page.folders(visible_folders, selected=current_folder.pk, limit=50)
        ```
        """
        term, parent, cursor = self.term, self.parent, self.cursor
        next_key = None
        loaded_by_id = {folder.pk: folder for folder in folder_tree} if folder_tree is not None else None
        if folder_tree is not None:
            candidates = [
                folder
                for folder in folder_tree
                if (term.casefold() in folder.name.casefold() if term else str(folder.parent_id or "") == parent)
            ]
            if cursor:
                candidates = [folder for folder in candidates if (folder.position, folder.name, str(folder.pk)) > tuple(cursor)]
            candidates.sort(key=lambda folder: (folder.position, folder.name, str(folder.pk)))
            rows = candidates[: limit + 1]
        else:
            if term:
                candidates = matches if matches is not None else queryset.filter(name__icontains=term)
            else:
                candidates = queryset.filter(parent_id=parent or None)
            candidates = candidates.annotate(has_children=Exists(queryset.filter(parent_id=OuterRef("pk"))))
            if cursor:
                position, name, pk = cursor
                candidates = candidates.filter(
                    Q(position__gt=position) | Q(position=position, name__gt=name) | Q(position=position, name=name, pk__gt=pk),
                )
            rows = list(candidates.order_by("position", "name", "pk")[: limit + 1])
        folders = rows[:limit]
        if len(rows) > limit:
            last = folders[-1]
            next_key = [last.position, last.name, str(last.pk)]

        preload = folder_tree is not None and not (term or parent or cursor)
        children = defaultdict(list)
        preloaded_ids = set()
        if preload and folder_tree is not None:
            for folder in folder_tree:
                children[folder.parent_id].append(folder)
            for siblings in children.values():
                siblings.sort(key=lambda folder: (folder.position, folder.name, str(folder.pk)))
            queue = deque(children[None])
            folders = []
            while queue and len(folders) < initial_limit:
                folder = queue.popleft()
                folders.append(folder)
                queue.extend(children[folder.pk])
            preloaded_ids = {folder.pk for folder in folders}
            roots = [folder for folder in folders if not folder.parent_id]
            next_key = None
            if len(roots) < len(children[None]):
                last = roots[-1]
                next_key = [last.position, last.name, str(last.pk)]

        def folder_by_id(pk):
            if loaded_by_id is not None:
                return loaded_by_id.get(pk)
            return queryset.annotate(has_children=Exists(queryset.filter(parent_id=OuterRef("pk")))).filter(pk=pk).first()

        # Keep the selected branch reachable even when its siblings are beyond
        # this page. Every ancestor is emitted before its selected descendant.
        reveal = []
        if not term and not cursor and selected:
            try:
                item = folder_by_id(queryset.model._meta.pk.to_python(selected))
            except (ValueError, TypeError, ValidationError):
                item = None
            while item:
                reveal.append(item)
                item = folder_by_id(item.parent_id) if item.parent_id else None
            if parent:
                reveal = [item for item in reveal if str(item.parent_id or "") == parent]
        by_id = {folder.pk: folder for folder in [*folders, *reveal]}
        pending = {folder.parent_id for folder in folders if folder.parent_id} - by_id.keys()
        while pending:
            if loaded_by_id is not None:
                ancestors = [loaded_by_id[pk] for pk in pending if pk in loaded_by_id]
            else:
                ancestors = list(
                    queryset.filter(pk__in=pending).annotate(has_children=Exists(queryset.filter(parent_id=OuterRef("pk")))),
                )
            by_id.update((folder.pk, folder) for folder in ancestors)
            pending = {folder.parent_id for folder in ancestors if folder.parent_id} - by_id.keys()
        if preload:
            for folder in by_id.values():
                siblings = children[folder.pk]
                included = [child for child in siblings if child.pk in preloaded_ids]
                folder.sidebar_children_loaded = len(included) == len(siblings)
                folder.sidebar_children_next = ""
                if included and not folder.sidebar_children_loaded:
                    last = included[-1]
                    folder.sidebar_children_next = signing.dumps(
                        [self.mode, term, str(folder.pk), *self.scope[3:], last.position, last.name, str(last.pk)],
                        salt="library-sidebar",
                        compress=True,
                    )
        if preload or term or (reveal and not parent):
            # Search and selected branches include ancestors before their leaves.
            folders = []

            visible_children = defaultdict(list)
            for folder in by_id.values():
                visible_children[folder.parent_id].append(folder)
            for siblings in visible_children.values():
                siblings.sort(key=lambda item: (item.position, item.name, str(item.pk)))

            def append_children(parent_id):
                for folder in visible_children[parent_id]:
                    folders.append(folder)
                    append_children(folder.pk)

            append_children(None)
        elif reveal:
            folders = list({folder.pk: folder for folder in [*folders, *reveal]}.values())
        return folders, by_id, next_key


def sidebar_response(request, context, template_name="django_folder_sidebar/sidebar_object_entries.html", **extra):
    """Return this JSON response from the view at `sidebar_url` when the browser searches, expands a branch or loads
    more rows.

    Supply the same `sidebar_entries` as on the first page. The browser uses the returned HTML to update the sidebar
    and the `next` cursor to request more rows.

    To keep custom rows consistent, pass the same `template_name` for paging and search.

    ```python
    response = sidebar_response(request, context, template_name="folders/rows.html")
    ```
    """
    html = render_to_string(template_name, {**context, "sidebar_rows_only": True, **extra}, request=request)
    return JsonResponse(
        {
            "html": html,
            "next": context.get("sidebar_next", ""),
            "choices": [{"id": str(row["id"]), "name": row["name"]} for row in context["sidebar_entries"]],
        }
    )
