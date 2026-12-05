// Shared by the homepage and the standalone interests page.
(() => {
  const keys = ["theme-light", "theme-dark"];
  const buttons = document.querySelectorAll(".theme-button");
  const heroArt = document.querySelector(".hero-art");
  function setTheme(theme, persist = true) {
    document.body.classList.remove(...keys);
    document.body.classList.add(theme);
    if (heroArt) heroArt.src = `assets/hero-earth-${theme === "theme-dark" ? "dark" : "light"}.png`;
    buttons.forEach(button => {
      const active = button.dataset.theme === theme;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    if (persist) {
      try { localStorage.setItem("portfolio-theme", theme); } catch { /* Storage may be disabled. */ }
    }
  }
  let saved;
  try { saved = localStorage.getItem("portfolio-theme"); } catch { /* Use system preference. */ }
  setTheme(keys.includes(saved) ? saved : (matchMedia("(prefers-color-scheme: dark)").matches ? "theme-dark" : "theme-light"));
  buttons.forEach(button => button.addEventListener("click", () => setTheme(button.dataset.theme)));
  window.addEventListener("pageshow", () => {
    try {
      const theme = localStorage.getItem("portfolio-theme");
      if (keys.includes(theme)) setTheme(theme, false);
    } catch { /* Keep the current theme. */ }
  });
})();
