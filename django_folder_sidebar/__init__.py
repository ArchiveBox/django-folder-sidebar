"""### `django_folder_sidebar/folder_sidebar.html`

Include the [sidebar](django_folder_sidebar/templates/django_folder_sidebar/folder_sidebar.html) beside the page content.
Pass `sidebar_label`, `sidebar_mode`, `library_root_url` and `sidebar_entries`. Each row has an `id`, `name`
and optional `url`.
- **New records** · Give `sidebar_add_actions` a list of links. Set `sidebar_add_label` to collect them under
  one **+** button and group consecutive entries by `family`.
- **Custom controls** · Extend the template to fill `mode_actions`, `current`, `create`, `menus` or `footer`.
- **Rename in place** · [Connect `FolderSidebar.initializeRename`](https://github.com/ArchiveBox/ArchiveBox/blob/dev/archivebox/templates/static/library/folders.js#L494) to the form that saves folder names.
- **Drag and drop** · [Connect `FolderSidebar.initializeDragging`](https://github.com/ArchiveBox/ArchiveBox/blob/dev/archivebox/templates/static/library/folders.js#L686) to move a folder before, after or inside another folder. Supply `moveRows` to handle records dropped on a folder.

### `sidebar_object_entries.html`

Set `sidebar_entries_template` to replace the [rows](django_folder_sidebar/templates/django_folder_sidebar/sidebar_object_entries.html).
Use the same template in `sidebar_response` so loaded rows match the first page. An entry’s `icon_url`
supplies an image, or `icon_symbol` selects an SVG icon.

Set [`entry.actions`](tests/urls.py) to a list of links with `label`, `url` and an optional `icon_symbol`. The **…** button appears on hover or keyboard focus and stays visible on small screens.

![Hovering over Toronto reveals its actions button](https://raw.githubusercontent.com/ArchiveBox/django-folder-sidebar/main/docs/images/folders.png)

### `sidebar_url`

Point this at a [GET view](tests/urls.py) that returns the rows the current user can see.
The browser sends `sidebar` and `sidebar_q`, adding `parent` for a branch or `cursor` for the next page.
It remembers expanded branches and the desktop panel's visibility in local storage.
"""
