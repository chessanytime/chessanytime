(() => {
  const header = document.querySelector("header");
  const explore = header?.querySelector(".resources-menu");
  const toggle = header?.querySelector(".nav-toggle");
  const primary = header?.querySelector(".primary-navigation");
  if (!header || !explore || !toggle || !primary) return;

  // Use the same native dropdown and styling as Explore on every page.
  const puzzleLinks = [
    ["puzzles.html?mode=practice", "Puzzle Arena", "puzzles"],
    ["puzzle-leaderboard.html", "Puzzle leaderboard", "puzzle-leaderboard"],
    ["puzzle-dashboard.html", "Puzzle dashboard", "puzzle-dashboard"]
  ];
  const existing = primary.querySelector(':scope > a[data-p="puzzles"]');
  const exploreDropdown = explore.querySelector(".resources-dropdown");
  if (exploreDropdown && !exploreDropdown.querySelector('[data-p="study"]')) {
    const study = document.createElement("a");
    study.href = "study/"; study.dataset.p = "study"; study.textContent = "Study";
    const before = exploreDropdown.querySelector('[data-p="blog"]');
    exploreDropdown.insertBefore(study, before || null);
  }
  if (existing && exploreDropdown) {
    const puzzles = document.createElement("details");
    puzzles.className = "resources-menu puzzles-menu";
    const group = document.createElement("div");
    group.className = "puzzles-nav-group";
    const summary = document.createElement("summary");
    summary.setAttribute("aria-label", "More puzzle options");
    summary.title = "More puzzle options";
    const arrow = document.createElement("span");
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "▾";
    summary.append(arrow);
    const panel = document.createElement("div");
    panel.className = "resources-dropdown";
    for (const [href, label, page] of puzzleLinks) {
      const link = document.createElement("a");
      link.href = href;
      link.textContent = label;
      link.dataset.p = page;
      panel.append(link);
    }
    puzzles.append(summary, panel);
    existing.replaceWith(group);
    existing.href = puzzleLinks[0][0];
    group.append(existing, puzzles);
    const style = document.createElement("style");
    style.textContent = `
      header .puzzles-nav-group{display:flex;align-items:center;gap:0;position:relative;flex:0 0 auto}
      header .puzzles-nav-group>a.l{padding-right:8px;border-radius:8px 0 0 8px}
      header .primary-navigation .puzzles-menu>summary{padding:10px 9px;border-radius:0 8px 8px 0;min-width:30px;text-align:center}
      header .puzzles-menu>summary span{margin:0;font-size:.8em}
      header .puzzles-menu .resources-dropdown{right:0;left:auto}
      header .puzzles-nav-group:has(.puzzles-menu.is-current)>a.l{background:#edf3fb;color:#173c70}
      header.is-scrolled .puzzles-nav-group:has(.puzzles-menu.is-current)>a.l{background:#ffffff12;color:#fff}
      @media(max-width:820px){
        header .puzzles-nav-group{display:grid;grid-template-columns:minmax(0,1fr);align-items:stretch}
        header .puzzles-nav-group>a.l{display:block;padding:11px 54px 11px 12px;border-radius:8px}
        header .primary-navigation .puzzles-menu{position:static}
        header .primary-navigation .puzzles-menu>summary{position:absolute;right:0;top:0;min-width:44px;padding:11px 12px;border-radius:0 8px 8px 0}
        header .puzzles-menu::after{display:none}
        header .primary-navigation .puzzles-menu>.resources-dropdown{position:static;width:100%;margin-top:4px}
      }
    `;
    document.head.append(style);
    exploreDropdown.querySelectorAll("a[href]").forEach(link => {
      const path = new URL(link.href, location.href).pathname.split("/").pop();
      if (["puzzles.html", "puzzle-leaderboard.html", "puzzle-dashboard.html"].includes(path)) link.remove();
    });
    if (typeof updateNavigation === "function") updateNavigation();
    // Both the bare puzzle URL and practice URL belong to Puzzle Arena.
    if (document.body.dataset.page === "puzzles") {
      puzzles.classList.add("is-current");
      existing.classList.add("on");
      existing.setAttribute("aria-current", "page");
      panel.querySelector('[data-p="puzzles"]').removeAttribute("aria-current");
    }
  }

  const menus = [...primary.querySelectorAll(".resources-menu")];
  const mobile = matchMedia("(max-width: 820px)");
  function closeMenus(except = null) {
    menus.forEach(menu => { if (menu !== except) menu.open = false; });
  }
  menus.forEach(menu => {
    const region = menu.closest(".puzzles-nav-group") || menu;
    let closeTimer;
    const cancelClose = () => clearTimeout(closeTimer);
    region.addEventListener("pointerenter", event => {
      if (mobile.matches || event.pointerType !== "mouse") return;
      cancelClose();
      closeMenus(menu);
      menu.open = true;
    });
    region.addEventListener("pointerleave", event => {
      if (mobile.matches || event.pointerType !== "mouse") return;
      closeTimer = setTimeout(() => {
        if (!menu.querySelector(".resources-dropdown")?.contains(document.activeElement)) menu.open = false;
      }, 180);
    });
  });
  function closeNavigation() {
    closeMenus();
    header.classList.remove("is-menu-open");
    toggle.setAttribute("aria-expanded", "false");
  }
  menus.forEach(menu => menu.addEventListener("toggle", () => {
    if (menu.open) closeMenus(menu);
  }));
  toggle.addEventListener("click", () => {
    const open = toggle.getAttribute("aria-expanded") !== "true";
    header.classList.toggle("is-menu-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    if (!open) closeMenus();
  });
  document.addEventListener("click", event => {
    if (!header.contains(event.target)) closeNavigation();
    else closeMenus(menus.find(menu => menu.contains(event.target)));
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape") return;
    const opened = menus.find(menu => menu.open);
    if (opened) {
      closeMenus();
      opened.querySelector("summary").focus();
    } else if (header.classList.contains("is-menu-open")) {
      closeNavigation();
      toggle.focus();
    }
  });
  header.addEventListener("focusout", event => {
    if (!header.contains(event.relatedTarget)) closeNavigation();
  });
  mobile.addEventListener("change", closeNavigation);
})();
