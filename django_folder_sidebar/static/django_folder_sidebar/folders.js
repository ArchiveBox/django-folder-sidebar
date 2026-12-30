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
      state.loadChildren = loadChildren;
      renderTree();
      return {
        refreshFolderTree, searchSidebar, toggleFolderSearch, loadChildren,
        get query() { return sidebarQuery; },
        get loading() { return searchTimer !== undefined || pendingPages.size > 0; },
      };
    }
  }

  window.FolderSidebar = {initializeTree, initializeMenu};
  if (!document.currentScript.hasAttribute('data-folder-sidebar')) return;
  const sidebar = document.getElementById('folder-sidebar');
  const button = sidebar.querySelector('.library-mode-toggle');
  if (button) {
    const menu = document.getElementById('library-mode-menu');
    initializeMenu(menu, () => button);
    button.addEventListener('keydown', event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (!menu.matches(':popover-open')) menu.showPopover();
      }
    });
  }
  initializeTree(sidebar).initializePaging();
})();
