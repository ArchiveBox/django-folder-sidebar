(() => {
  // A menu may have multiple triggers, including newly loaded rows.
  function initializeMenu(menu, getButton, onToggle) {
    const items = [...menu.querySelectorAll('[role=menuitem], [role=menuitemradio]')];
    function positionMenu() {
      const rect = getButton().getBoundingClientRect();
      const box = menu.getBoundingClientRect();
      menu.style.left = `${Math.max(8, Math.min(innerWidth - box.width - 8, rect.right - box.width))}px`;
      const top = rect.bottom + box.height + 12 <= innerHeight ? rect.bottom + 4 : rect.top - box.height - 4;
      menu.style.top = `${Math.max(8, Math.min(innerHeight - box.height - 8, top))}px`;
    }
    // The browser opens the popover before it delivers toggle. Measure it
    // while invisible so even a reused menu first appears at its new trigger.
    menu.addEventListener('beforetoggle', event => {
      if (event.newState === 'open') menu.removeAttribute('data-positioned');
    });
    function syncMenu(open) {
      if (open && menu.hasAttribute('data-positioned')) return;
      getButton().setAttribute('aria-expanded', String(open));
      onToggle?.(open);
      if (open) {
        positionMenu();
        menu.setAttribute('data-positioned', '');
        // Keep the first focused item visible when a tall menu is reopened.
        menu.scrollTop = 0;
        items.find(item => !item.hidden && !item.disabled && item.getClientRects().length)?.focus({preventScroll:true});
        window.addEventListener('resize', positionMenu);
        window.addEventListener('scroll', positionMenu, true);
      } else {
        window.removeEventListener('resize', positionMenu);
        window.removeEventListener('scroll', positionMenu, true);
      }
    }
    menu.addEventListener('toggle', event => syncMenu(event.newState === 'open'));
    // Native triggers can open a menu before this deferred script has run.
    if (menu.matches(':popover-open')) syncMenu(true);
    menu.addEventListener('keydown', event => {
      if (event.target.matches('input')) return;
      if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
        event.preventDefault();
        const visibleItems = items.filter(item => !item.hidden && !item.disabled && item.getClientRects().length);
        const index = visibleItems.indexOf(document.activeElement);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? visibleItems.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + visibleItems.length) % visibleItems.length;
        visibleItems[next]?.focus();
      } else if (event.key === 'Tab') menu.hidePopover();
    });
  }

  function initializeTree(sidebar, {
    folderExpansionKey = 'library-expansion.' + sidebar.dataset.mode,
    searchTree = sidebar.hasAttribute('data-tree-navigation'),
  } = {}) {
    const treeNavigation = sidebar.hasAttribute('data-tree-navigation');
    const search = sidebar.querySelector('.folder-search');
    const folderPath = (sidebar.dataset.folderPath || '').split(',').filter(Boolean);
    // Search pages include their own ancestors. Opening them must not
    // expand every matching branch after the search is cleared.
    const rows = [];
    const rowsById = new Map();
    const folderExpansion = new Map();
    const searchCollapsed = new Set();
    try {
      const saved = JSON.parse(localStorage.getItem(folderExpansionKey) || '{}');
      (saved.expanded || []).forEach(id => folderExpansion.set(id, true));
      (saved.collapsed || []).forEach(id => folderExpansion.set(id, false));
    } catch (_) {}
    const revealedFolders = new Set(folderPath.filter(id => folderExpansion.get(id) !== false));
    function saveFolderExpansion() {
      const expanded = [], collapsed = [];
      for (const [id, open] of folderExpansion) (open ? expanded : collapsed).push(id);
      try {localStorage.setItem(folderExpansionKey, JSON.stringify({expanded, collapsed}));} catch (_) {}
    }
    function isFolderExpanded(id) {
      return searchTree && search.value.trim() ? !searchCollapsed.has(id) : revealedFolders.has(id) || folderExpansion.get(id) === true;
    }

    function initializeTreeRows() {
      rows.length = 0;
      rowsById.clear();
      for (const row of sidebar.querySelectorAll('.folder-row')) {
        rows.push(row);
        rowsById.set(row.dataset.folderId, row);
        // Consume the initial expansion once. Appending another page must
        // preserve branches that the user has since collapsed.
        if (row.hasAttribute('data-expanded')) {
          revealedFolders.add(row.dataset.folderId);
          row.removeAttribute('data-expanded');
        }
      }
    }
    // One handler also covers branches added later by search and pagination.
    sidebar.addEventListener('click', event => {
      const row = event.target.closest('.folder-toggle, .library-branch-label')?.closest('.folder-row');
      if (!row || !row.querySelector('.folder-toggle')) return;
      const id = row.dataset.folderId;
      const open = !isFolderExpanded(id);
      if (searchTree && search.value.trim()) {
        if (open) searchCollapsed.delete(id);
        else searchCollapsed.add(id);
      } else {
        revealedFolders.delete(id);
        folderExpansion.set(id, open);
        saveFolderExpansion();
        if (open && !row.dataset.childrenLoaded) state.loadChildren?.(row);
      }
      renderTree();
    });

    function renderTree() {
      if (!treeNavigation) return;
      const loadedParents = searchTree && search.value.trim() ? new Set(rows.map(row => row.dataset.parentId)) : null;
      rows.forEach(row => {
        let parent = row.dataset.parentId;
        let hidden = false;
        while (parent) {
          if (!isFolderExpanded(parent)) hidden = true;
          parent = rowsById.get(parent)?.dataset.parentId;
        }
        if (row.hidden !== hidden) row.hidden = hidden;
        const toggle = row.querySelector('.folder-toggle');
        if (toggle) {
          const expanded = isFolderExpanded(row.dataset.folderId) && (!loadedParents || loadedParents.has(row.dataset.folderId));
          const label = `${expanded ? 'Collapse' : 'Expand'} ${row.dataset.folderName}`;
          if (toggle.getAttribute('aria-expanded') !== String(expanded)) {
            toggle.setAttribute('aria-expanded', String(expanded));
            row.querySelector('.library-branch-label')?.setAttribute('aria-expanded', String(expanded));
            toggle.setAttribute('aria-label', label);
            toggle.title = label;
          }
          if (expanded && !hidden && !loadedParents && !row.dataset.childrenRequested) state.loadChildren?.(row);
        }
      });
      sidebar.querySelectorAll('.library-child-more').forEach(button => {
        let parent = button.dataset.parent;
        let hidden = false;
        while (parent) {if (!isFolderExpanded(parent)) hidden = true; parent = rowsById.get(parent)?.dataset.parentId;}
        button.hidden = hidden || !button.dataset.cursor;
      });
    }

    // Layout can restore collapsed rows during parsing, before the page
    // is ready to fetch more children or initialize actions on new rows.
    const state = {rows, rowsById, folderExpansion, revealedFolders,
      saveFolderExpansion, isFolderExpanded, renderTree, initializePaging};
    initializeTreeRows();
    renderTree();
    return state;

    function initializePaging({onRows, loadSearchChildren = false} = {}) {
      const tree = sidebar.querySelector('.folder-tree');
      const empty = sidebar.querySelector('.folder-search-empty');
      const more = sidebar.querySelector('.library-load-more');
      const loading = sidebar.querySelector('.library-load-status');
      more.dataset.cursor = sidebar.dataset.next || '';
      let sidebarQuery = search.value;
      let pageRequests = new AbortController();
      let searchTimer;
      const pendingPages = new Set();
      let loadError = '';
      function refreshFolderTree(html, createdId, next) {
        if (sidebarQuery || searchTimer !== undefined) {
          searchSidebar();
        } else {
          const fragment = document.createElement('template');
          fragment.innerHTML = html;
          resetPageRequests();
          replaceTree(fragment.content, next);
          refreshRows();
          let parent = rowsById.get(createdId)?.dataset.parentId;
          while (parent) {
            revealedFolders.add(parent);
            parent = rowsById.get(parent)?.dataset.parentId;
          }
          loading.hidden = true;
          renderTree();
        }
      }
      function refreshRows() {
        initializeTreeRows();
        onRows?.();
      }
      function resetPageRequests() {
        pageRequests.abort();
        pageRequests = new AbortController();
        pendingPages.clear();
        more.disabled = false;
        loadError = '';
      }
      function replaceTree(fragment, next = '') {
        tree.querySelectorAll('.library-child-more').forEach(button => observer.unobserve(button));
        tree.replaceChildren(fragment, more, loading);
        more.dataset.cursor = next;
        more.hidden = !next;
      }
      function appendSearchFolders(fragment) {
        // A later page can have more children of a folder from an earlier page.
        const branchEnds = new Map();
        function recordBranchEnd(row) {
          for (let ancestor = row; ancestor; ancestor = rowsById.get(ancestor.dataset.parentId)) {
            const id = ancestor.dataset.folderId;
            const end = branchEnds.get(id);
            if (end && (row.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING)) break;
            branchEnds.set(id, row);
          }
        }
        rows.forEach(recordBranchEnd);
        for (const row of fragment.querySelectorAll('.folder-row')) {
          const id = row.dataset.folderId;
          if (rowsById.has(id)) continue;
          const parentEnd = branchEnds.get(row.dataset.parentId);
          if (parentEnd) parentEnd.after(row);
          else more.before(row);
          rowsById.set(id, row);
          recordBranchEnd(row);
        }
      }
      async function loadPage(button, replace=false) {
        if (button.disabled || (!replace && button.hidden) || !tree.contains(button)) return;
        const signal = pageRequests.signal;
        button.disabled = true;
        if (!pendingPages.size) loadError = '';
        pendingPages.add(button);
        loading.hidden = false; loading.textContent = 'Loading…';
        try {
          const url = new URL(sidebar.dataset.sidebarUrl, location.href);
          url.search = location.search;
          url.searchParams.set('sidebar', sidebar.dataset.mode);
          url.searchParams.set('sidebar_q', sidebarQuery);
          url.searchParams.delete('cursor');
          url.searchParams.delete('parent');
          if (!replace && button.dataset.cursor) url.searchParams.set('cursor', button.dataset.cursor);
          if (button.dataset.parent) url.searchParams.set('parent', button.dataset.parent);
          const response = await fetch(url, {credentials:'same-origin', signal});
          if (!response.ok) throw new Error('Could not load sidebar.');
          const result = await response.json();
          if (signal.aborted) return;
          const fragment = document.createElement('template');
          fragment.innerHTML = result.html;
          if (replace) {
            replaceTree(fragment.content, result.next);
          } else {
            if (sidebarQuery && treeNavigation && !button.dataset.parent) {
              appendSearchFolders(fragment.content);
            } else {
              fragment.content.querySelectorAll('.folder-row').forEach(row => {
                if (rowsById.has(row.dataset.folderId)) row.remove();
              });
              button.before(fragment.content);
            }
            button.dataset.cursor = result.next;
            button.hidden = !result.next;
            if (button.dataset.parent) rowsById.get(button.dataset.parent).dataset.childrenLoaded = 'true';
          }
          refreshRows();
          renderTree();
          empty.hidden = !sidebarQuery || Boolean(result.next || tree.querySelector('.folder-row, .library-entry'));
          observer.unobserve(button);
          if (!button.hidden) observer.observe(button);
        } catch (error) {
          if (!signal.aborted) loadError = error.message;
        } finally {
          if (!signal.aborted) {
            button.disabled = false;
            pendingPages.delete(button);
            if (!pendingPages.size) {
              loading.hidden = !loadError;
              if (loadError) loading.textContent = loadError;
            }
          }
        }
      }
      function loadChildren(row) {
        if ((sidebarQuery && !loadSearchChildren) || !tree.contains(row)) return;
        row.dataset.childrenRequested = 'true';
        let button = [...tree.querySelectorAll('.library-child-more')].find(item => item.dataset.parent === row.dataset.folderId);
        if (!button) {
          button = document.createElement('button'); button.type = 'button';
          button.className = 'library-child-more'; button.textContent = 'Load more';
          button.dataset.parent = row.dataset.folderId;
          button.dataset.cursor = row.dataset.childrenNext || '';
          let branchEnd = row;
          for (let next = row.nextElementSibling; next?.classList.contains('folder-row'); next = next.nextElementSibling) {
            let parent = next.dataset.parentId;
            while (parent && parent !== row.dataset.folderId) parent = rowsById.get(parent)?.dataset.parentId;
            if (!parent) break;
            branchEnd = next;
          }
          branchEnd.after(button);
          button.addEventListener('click', () => loadPage(button));
          observer.observe(button);
        }
        button.hidden = false;
        return loadPage(button);
      }
      const observer = new IntersectionObserver(items => {
        for (const item of items) if (item.isIntersecting && item.target.dataset.cursor) loadPage(item.target);
      }, {root:tree, rootMargin:'100px'});
      observer.observe(more);
      more.addEventListener('click', () => loadPage(more));
      function searchSidebar() {
        clearTimeout(searchTimer);
        resetPageRequests();
        sidebarQuery = search.value.trim();
        searchCollapsed.clear();
        replaceTree(document.createDocumentFragment());
        rows.length = 0;
        rowsById.clear();
        empty.hidden = true;
        loading.hidden = false;
        loading.textContent = 'Loading…';
        searchTimer = setTimeout(() => {
          searchTimer = undefined;
          loadPage(more, true);
        }, 25);
      }
      search.addEventListener('input', () => {
        if (sidebarQuery || search.value.trim()) searchSidebar();
      });
      const searchToggle = sidebar.querySelector('.folder-search-toggle');
      const sectionLabel = sidebar.querySelector('.folder-section-label');
      function toggleFolderSearch(open) {
        search.hidden = !open;
        sectionLabel.hidden = open;
        searchToggle.setAttribute('aria-expanded', String(open));
        searchToggle.setAttribute('aria-label', open ? 'Close sidebar search' : search.getAttribute('aria-label'));
        searchToggle.title = open ? 'Close sidebar search' : search.getAttribute('aria-label');
        if (open) search.focus();
        else {
          search.value = '';
          if (sidebarQuery) searchSidebar();
          searchToggle.focus();
        }
      }
      if (sidebarQuery) toggleFolderSearch(true);
      searchToggle.addEventListener('click', () => toggleFolderSearch(search.hidden));

      search.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          toggleFolderSearch(false);
        }
      });
      const sortMenu = sidebar.querySelector('#library-sort-menu');
      sortMenu?.addEventListener('click', event => {
        const choice = event.target.closest('[data-sidebar-sort]');
        if (!choice) return;
        sortMenu.hidePopover();
        sidebar.querySelector('.library-sort-toggle').focus({preventScroll: true});
        if (choice.getAttribute('aria-checked') === 'true') return;
        const sort = choice.dataset.sidebarSort;
        const setSort = url => {
          if (sort === sortMenu.querySelector('[data-sidebar-sort]').dataset.sidebarSort) url.searchParams.delete('sidebar_sort');
          else url.searchParams.set('sidebar_sort', sort);
          return url;
        };
        history.replaceState(history.state, '', setSort(new URL(location.href)));
        sidebar.querySelectorAll('.library-root-link, [data-sidebar-mode-link][data-sortable]').forEach(link => {
          link.href = setSort(new URL(link.href));
        });
        sortMenu.querySelectorAll('[data-sidebar-sort]').forEach(item => {
          item.setAttribute('aria-checked', String(item === choice));
        });
        searchSidebar();
      });
      state.loadChildren = loadChildren;
      renderTree();
      return {
        refreshFolderTree, searchSidebar, toggleFolderSearch, loadChildren,
        get query() { return sidebarQuery; },
        get loading() { return searchTimer !== undefined || pendingPages.size > 0; },
      };
    }
  }

  function initializeMenus(root, configure) {
    const groups = new Map();
    root.querySelectorAll('[popovertarget]').forEach(button => {
      const id = button.getAttribute('popovertarget');
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(button);
    });
    groups.forEach((buttons, id) => {
      let button = buttons[0];
      const menu = document.getElementById(id);
      if (!menu?.classList.contains('folder-menu') || menu.dataset.initialized) return;
      menu.dataset.initialized = 'true';
      const getButton = () => button;
      const actions = configure?.(menu, getButton);
      function activate(trigger) {
        button.setAttribute('aria-expanded', 'false');
        button = trigger;
        actions?.activate(trigger);
      }
      // A shared menu also serves new rows appended by paging.
      const shared = id === 'library-entry-menu';
      for (const target of shared ? [document] : buttons) {
        const triggerFor = event => shared ? event.target.closest('[popovertarget="library-entry-menu"]') : target;
        target.addEventListener('click', event => {
          const trigger = triggerFor(event);
          if (trigger) activate(trigger);
        });
        target.addEventListener('keydown', event => {
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          const trigger = triggerFor(event);
          if (!trigger) return;
          event.preventDefault();
          activate(trigger);
          if (!menu.matches(':popover-open')) menu.showPopover();
        });
      }
      initializeMenu(menu, getButton, open => {
        button.closest('.library-entry')?.classList.toggle('has-open-menu', open);
        actions?.toggle(open);
      });
    });
  }

  const sidebars = new WeakMap();
  function initializeSidebar(sidebar) {
    if (!sidebar) return;
    const existing = sidebars.get(sidebar);
    if (existing) return existing;

    const library = sidebar.parentElement;
    const toggle = sidebar.querySelector('.folder-mobile-toggle');
    const viewport = matchMedia(`(max-width: ${sidebar.dataset.mobileWidth || 767}px)`);
    const mode = sidebar.dataset.mode || 'folders';
    const folderName = sidebar.querySelector('.folder-row:has([aria-current="page"])')?.dataset.folderName ||
      sidebar.querySelector('.library-entry [aria-current=page]')?.textContent.trim() ||
      sidebar.querySelector('.library-root-link').textContent;
    const prefix = sidebar.dataset.storagePrefix || '';
    const modeDestinationKey = prefix + 'sidebar-mode-destination';
    // Restore the tree before revealing its links. Waiting for DOMContentLoaded
    // briefly exposes every collapsed child, moving the next click to another row.
    const folderMode = mode === 'folders';
    const state = {
      viewport, desktopHidden: false, mobileCollapsed: sidebar.hasAttribute('data-collapsed'), apply, showDesktopSidebar,
      tree: initializeTree(sidebar, {
        folderExpansionKey: folderMode ? prefix + 'folder-expansion' : `${prefix}library-expansion.${mode}`,
        searchTree: sidebar.hasAttribute('data-search-tree'),
      }),
    };
    try {state.desktopHidden = localStorage.getItem(prefix + 'sidebar-hidden') === 'true';} catch (_) {}
    try {
      const destination = sessionStorage.getItem(modeDestinationKey);
      sessionStorage.removeItem(modeDestinationKey);
      if (viewport.matches && destination === location.pathname + location.search) state.mobileCollapsed = false;
    } catch (_) {}
    sidebar.querySelector('#library-mode-menu')?.addEventListener('click', event => {
      const link = event.target.closest('a[href]');
      if (!link || !viewport.matches || event.defaultPrevented || event.button !== 0 ||
          event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      // When the phone toolbar is the only reopen control, keep the current view.
      if (state.mobileCollapsed && link.dataset.sidebarModeLink === mode &&
          library.querySelector('[data-mobile-mode]')?.getClientRects().length) {
        event.preventDefault();
        event.currentTarget.hidePopover();
        state.mobileCollapsed = false;
        apply();
        toggle.focus();
        return;
      }
      try {sessionStorage.setItem(modeDestinationKey, link.pathname + link.search);} catch (_) {}
    });
    function apply() {
      const narrow = viewport.matches;
      const hidden = narrow ? state.mobileCollapsed : state.desktopHidden;
      sidebar.classList.toggle('is-collapsed', state.mobileCollapsed);
      library.classList.toggle('sidebar-hidden', !narrow && state.desktopHidden);
      toggle.setAttribute('aria-expanded', String(!hidden));
      toggle.setAttribute('aria-label', `${hidden ? 'Show' : 'Hide'} ${mode}`);
      toggle.title = toggle.getAttribute('aria-label');

      const reopen = library.querySelector('.folder-sidebar-reopen');
      if (!reopen) return;
      const caption = reopen.querySelector('span');
      if (caption.textContent !== folderName) caption.textContent = folderName;
      reopen.title = `Show ${mode} · ${folderName}`;
      reopen.setAttribute('aria-label', `Show ${mode}`);
      reopen.hidden = narrow || !state.desktopHidden;
    }
    function showDesktopSidebar() {
      state.desktopHidden = false;
      try {localStorage.setItem(prefix + 'sidebar-hidden', 'false');} catch (_) {}
      apply();
    }
    viewport.addEventListener('change', apply);
    toggle.addEventListener('click', () => {
      if (viewport.matches) {
        state.mobileCollapsed = !state.mobileCollapsed;
        const search = sidebar.querySelector('.folder-search');
        if (state.mobileCollapsed && !search.hidden) sidebar.querySelector('.folder-search-toggle').click();
      } else {
        state.desktopHidden = true;
        try {localStorage.setItem(prefix + 'sidebar-hidden', 'true');} catch (_) {}
      }
      apply();
      if (!viewport.matches) library.querySelector('.folder-sidebar-reopen').focus();
    });
    library.addEventListener('click', event => {
      if (!event.target.closest('.folder-sidebar-reopen')) return;
      showDesktopSidebar();
      toggle.focus();
    });
    sidebars.set(sidebar, state);
    apply();
    return state;
  }

  function initializeRename(sidebar, folderForm) {
    const {rows, rowsById} = initializeSidebar(sidebar).tree;
    let activeRename;
    function renameFolder(button) {
      if (activeRename?.busy) return;
      activeRename?.finish(false);
      const row = button.closest('.folder-row');
      const link = row.querySelector('a.folder-link');
      const label = link.querySelector('[data-folder-label]');
      const action = row.querySelector('.folder-menu-toggle');
      const status = sidebar.querySelector('.folder-drop-status');
      const originalName = row.dataset.folderName;
      const originalPath = link.title;
      const wasDraggable = row.draggable;
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'folder-inline-name';
      input.setAttribute('aria-label', 'Folder name');
      input.maxLength = 100;
      input.value = originalName;
      const editor = document.createElement('span');
      editor.className = 'library-link folder-link folder-inline-editor';
      if (!link.firstElementChild.matches('.folder-title-emoji')) editor.append(link.firstElementChild.cloneNode(true));
      editor.append(input);
      const state = activeRename = {
        busy: false,
        finish(focus = true) {
          link.hidden = false;
          editor.remove();
          row.draggable = wasDraggable;
          status.textContent = '';
          activeRename = null;
          if (focus) action.focus();
        },
      };

      button.closest('.folder-menu:popover-open')?.hidePopover();
      row.draggable = false;
      link.hidden = true;
      link.after(editor);
      input.focus();
      input.select();
      input.addEventListener('keydown', async event => {
        if (event.isComposing || !['Enter', 'Escape'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        if (state.busy) return;
        if (event.key === 'Escape' || input.value.trim() === originalName) return state.finish();
        if (!input.value.trim()) return;
        state.busy = input.readOnly = true;
        const body = new FormData();
        body.set('csrfmiddlewaretoken', folderForm.elements.csrfmiddlewaretoken.value);
        body.set('folder_id', row.dataset.folderId);
        body.set('name', input.value.trim());
        body.set('rename', '1');
        try {
          const response = await fetch(folderForm.action, {method:'POST', body, credentials:'same-origin'});
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || 'Could not rename folder.');
          const [emoji, name] = result.display;
          const icon = link.firstElementChild;
          if (emoji) {
            const lead = document.createElement('span');
            lead.className = 'folder-title-emoji';
            lead.setAttribute('aria-hidden', 'true');
            lead.textContent = emoji;
            icon.replaceWith(lead);
            link.setAttribute('aria-label', result.name);
          } else {
            if (icon.matches('.folder-title-emoji')) {
              const ns = 'http://www.w3.org/2000/svg';
              const svg = document.createElementNS(ns, 'svg');
              const use = document.createElementNS(ns, 'use');
              svg.setAttribute('aria-hidden', 'true');
              use.setAttribute('href', row.dataset.smart === 'true' ? '#library-smart' : '#library-folder');
              svg.append(use);
              icon.replaceWith(svg);
            }
            link.removeAttribute('aria-label');
          }
          label.textContent = name;
          link.title = result.path_label;
          const url = new URL(link.href);
          url.searchParams.set('folder_label', result.name);
          link.href = url.search;
          row.dataset.folderName = result.name;
          for (const command of row.querySelectorAll('.folder-edit')) command.dataset.name = result.name;
          const menu = button.closest('.folder-menu');
          menu.setAttribute('aria-label', result.name);
          for (const control of row.querySelectorAll(':scope > .folder-toggle, :scope > .folder-row-actions [aria-label]')) {
            const aria = control.getAttribute('aria-label');
            if (!aria.endsWith(originalName)) continue;
            const next = aria.slice(0, -originalName.length) + result.name;
            control.setAttribute('aria-label', next);
            control.title = next;
          }
          // Keep loaded descendant paths correct without replacing lazy or expanded rows.
          for (const child of rows) {
            let ancestor = child.dataset.parentId;
            while (ancestor && ancestor !== row.dataset.folderId) ancestor = rowsById.get(ancestor)?.dataset.parentId;
            if (ancestor !== row.dataset.folderId) continue;
            const childLink = child.querySelector('a.folder-link');
            if (childLink?.title.startsWith(originalPath + ' / ')) {
              childLink.title = result.path_label + childLink.title.slice(originalPath.length);
            }
          }
          if (link.getAttribute('aria-current') === 'page') sidebar.querySelector('.folder-current').textContent = result.name;
          state.finish();
        } catch (error) {
          status.textContent = error.message;
          input.focus();
        } finally {
          state.busy = input.readOnly = false;
        }
      });
    }
    document.addEventListener('click', event => {
      const rename = event.target.closest('.folder-rename');
      if (rename) renameFolder(rename);
    });
  }

  function initializeDragging(sidebar, paging, {folderForm, folderMode, objectMode, folderType, isDragging, clearDrag, moveRows}) {
    const sidebarLayout = initializeSidebar(sidebar);
    const {rows, folderExpansion, revealedFolders, isFolderExpanded, saveFolderExpansion, renderTree} = sidebarLayout.tree;
    const mobileViewport = sidebarLayout.viewport;
    let sidebarDwellTimer = null;
    function clearSidebarDwell() {
      clearTimeout(sidebarDwellTimer);
      sidebarDwellTimer = null;
    }
    mobileViewport.addEventListener('change', clearSidebarDwell);
    // Reveal the desktop sidebar without focusing a control or changing the drop.
    function updateSidebarDwell(event) {
      if (!isDragging() || event.dataTransfer?.types.includes(folderType) ||
          !sidebarLayout.desktopHidden || mobileViewport.matches || event.clientX < 0 || event.clientX > 18) {
        clearSidebarDwell();
        return;
      }
      if (sidebarDwellTimer !== null) return;
      sidebarDwellTimer = setTimeout(() => {
        sidebarDwellTimer = null;
        if (!isDragging() || !sidebarLayout.desktopHidden || mobileViewport.matches) return;
        sidebarLayout.showDesktopSidebar();
      }, 1000);
    }
    document.addEventListener('dragenter', updateSidebarDwell);
    document.addEventListener('dragover', updateSidebarDwell);
    document.addEventListener('dragleave', event => {
      if (!event.relatedTarget) clearSidebarDwell();
    });
    document.addEventListener('drop', clearSidebarDwell, true);
    // A cancelled drag may end without a drop or a final dragleave.
    document.addEventListener('dragend', clearSidebarDwell, true);
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') clearSidebarDwell();
    });
    const {loadChildren} = paging;
    const status = sidebar.querySelector('.folder-drop-status');
    const mobileDragViewport = matchMedia('(max-width: 767px)');
    let movingFolder = null;
    let expandTimer;
    function initializeFolderDragging(folderRows) {
      folderRows.forEach(row => {
        row.draggable = !mobileDragViewport.matches;
        row.addEventListener('dragstart', event => {
          const target = event.target instanceof Element ? event.target : event.target.parentElement;
          if (target?.closest('button,input')) {event.preventDefault(); return;}
          movingFolder = row.dataset.folderId;
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData(folderType, movingFolder);
          row.classList.add('folder-dragging');
          status.textContent = 'Drop inside a folder to nest, or between folders to reorder.';
        });
        row.addEventListener('dragend', () => {
          const cancelled = movingFolder;
          clearDrag();
          if (cancelled) status.textContent = '';
        });
      });
    }
    if (folderMode) {
      initializeFolderDragging(rows);
      rows.forEach(row => row.dataset.dragInitialized = 'true');
    }
    const rootTarget = sidebar.querySelector('.library-root-link');
    rootTarget.dataset.folderId = '';
    if (!objectMode) rootTarget.classList.add('folder-drop-target');
    function placement(target, event) {
      if (!movingFolder || !target.dataset.folderId) return 'inside';
      const rect = target.getBoundingClientRect();
      const fraction = (event.clientY - rect.top) / rect.height;
      return fraction < .25 ? 'before' : fraction > .75 ? 'after' : 'inside';
    }
    function canDrop(target) {
      if (isDragging()) return target !== rootTarget;
      if (!movingFolder) return false;
      let ancestor = target;
      while (ancestor) {
        if (ancestor.dataset.folderId === movingFolder) return false;
        ancestor = rows.find(row => row.dataset.folderId === ancestor.dataset.parentId);
      }
      return true;
    }
    let hoverTarget = null;
    let hoverPlacement = null;
    function clearDropTarget() {
      hoverTarget?.classList.remove('drop-active','drop-before','drop-after');
      hoverTarget = null;
      hoverPlacement = null;
      clearTimeout(expandTimer);
      expandTimer = null;
    }
    function initializeDropTargets(targets) {
      targets.forEach(target => {
        target.addEventListener('dragover', event => {
          if (!isDragging() && !movingFolder) return;
          event.preventDefault();
          if (!canDrop(target)) {
            event.dataTransfer.dropEffect = 'none';
            clearDropTarget();
            return;
          }
          event.dataTransfer.dropEffect = 'move';
          const position = placement(target, event);
          if (hoverTarget !== target || hoverPlacement !== position) clearDropTarget();
          hoverTarget = target;
          hoverPlacement = position;
          target.classList.toggle('drop-before', position === 'before');
          target.classList.toggle('drop-after', position === 'after');
          target.classList.toggle('drop-active', position === 'inside');
          if (position === 'inside' && !paging.query && !isFolderExpanded(target.dataset.folderId) && target.querySelector('.folder-toggle') && !expandTimer) {
            expandTimer = setTimeout(() => {
              revealedFolders.add(target.dataset.folderId);
              if (!target.dataset.childrenLoaded) loadChildren(target);
              renderTree();
              expandTimer = null;
            }, 600);
          }
        });
        target.addEventListener('dragleave', event => {if (!target.contains(event.relatedTarget) && hoverTarget === target) clearDropTarget();});
        target.addEventListener('drop', async event => {
          if (!isDragging() && !movingFolder) return;
          event.preventDefault();
          if (!canDrop(target)) {clearDrag(); status.textContent = ''; return;}
          if (movingFolder) {
            const data = new FormData();
            data.set('folder_id', movingFolder); data.set('target_id', target.dataset.folderId); data.set('placement', placement(target,event));
            data.set('csrfmiddlewaretoken', folderForm.elements.csrfmiddlewaretoken.value);
            clearDrag(); status.textContent = 'Moving folder…';
            try {
              const response = await fetch(sidebar.dataset.moveUrl, {method:'POST',body:data,credentials:'same-origin'});
              const result = await response.json();
              if (!response.ok) throw new Error(result.error || 'Could not move folder.');
              let ancestor = data.get('placement') === 'inside' ? target : rows.find(row => row.dataset.folderId === target.dataset.parentId);
              while (ancestor) {
                if (ancestor.dataset.folderId) folderExpansion.set(ancestor.dataset.folderId, true);
                ancestor = rows.find(row => row.dataset.folderId === ancestor.dataset.parentId);
              }
              saveFolderExpansion();
              location.reload();
            } catch (error) {status.textContent = error.message;}
            return;
          }
          moveRows(target);
        });
      });
    }
    initializeDropTargets(sidebar.querySelectorAll('.folder-drop-target'));
    return {
      clear() {
        movingFolder = null;
        clearSidebarDwell();
        clearDropTarget();
        sidebar.querySelector('.folder-dragging')?.classList.remove('folder-dragging');
      },
      refresh() {
        const fresh = rows.filter(row => !row.dataset.dragInitialized);
        initializeFolderDragging(fresh);
        initializeDropTargets(fresh);
        fresh.forEach(row => row.dataset.dragInitialized = 'true');
      },
    };
  }

  window.FolderSidebar = {initializeRename, initializeDragging, initializeTree, initializeMenu, initializeMenus, initializeSidebar};
  if (!document.currentScript.hasAttribute('data-folder-sidebar')) return;
  const sidebar = document.getElementById('folder-sidebar');
  initializeMenus(sidebar);
  initializeSidebar(sidebar).tree.initializePaging({onRows: () => initializeMenus(sidebar)});
})();
