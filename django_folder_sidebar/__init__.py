"""### `django_folder_sidebar/folder_sidebar.html`

Include the [sidebar](django_folder_sidebar/templates/django_folder_sidebar/folder_sidebar.html) beside the page content.
Pass `sidebar_label`, `sidebar_mode`, `library_root_url` and `sidebar_entries`. Each row has an `id`, `name` and optional `url`.
Extend the template to fill `mode_actions`, `current`, `create`, `menus` or `footer`.

### `sidebar_object_entries.html`

Set `sidebar_entries_template` to replace the [rows](django_folder_sidebar/templates/django_folder_sidebar/sidebar_object_entries.html).
Use the same template in [`sidebar_response`](#sidebar_response) so loaded rows match the first page.

### `sidebar_url`

Point this at a [GET view](tests/urls.py) that returns the rows the current user can see.
The browser sends `sidebar` and `sidebar_q`, adding `parent` for a branch or `cursor` for the next page.
It remembers expanded branches and the desktop panel's visibility in local storage.
"""
