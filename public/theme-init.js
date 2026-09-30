// Aplica o tema ANTES de a página aparecer (evita piscar o tema errado).
// Sem escolha salva, segue o tema do sistema (claro ou escuro).
// Arquivo separado (não script embutido) por causa da CSP do site.
(function () {
  var theme = null;
  try {
    theme = localStorage.getItem("climaagora-theme");
  } catch (e) {}
  if (theme !== "light" && theme !== "dark") {
    theme = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  var root = document.documentElement;
  root.dataset.theme = theme;
  var meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.content = theme;
  var tc = document.querySelector('meta[name="theme-color"]');
  if (tc) tc.content = theme === "light" ? "#f4efe6" : "#1c1a17";
})();
