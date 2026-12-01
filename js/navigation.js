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
  if (existing && exploreDropdown) {
    const puzzles = document.createElement("details");
    puzzles.className = "resources-menu puzzles-menu";
    const summary = document.createElement("summary");
    summary.append("Puzzles ");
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
    existing.replaceWith(puzzles);
    exploreDropdown.querySelectorAll("a[href]").forEach(link => {
      const path = new URL(link.href, location.href).pathname.split("/").pop();
      if (["puzzles.html", "puzzle-leaderboard.html", "puzzle-dashboard.html"].includes(path)) link.remove();
    });
    if (typeof updateNavigation === "function") updateNavigation();
    // Both the bare puzzle URL and practice URL belong to Puzzle Arena.
    if (document.body.dataset.page === "puzzles") {
      puzzles.classList.add("is-current");
      panel.querySelector('[data-p="puzzles"]').setAttribute("aria-current", "page");
    }
  }

  const menus = [...primary.querySelectorAll(".resources-menu")];
  const mobile = matchMedia("(max-width: 820px)");
  function closeMenus(except = null) {
    menus.forEach(menu => { if (menu !== except) menu.open = false; });
  }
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
