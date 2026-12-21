/* Runs before first paint: marks JS as on, and skips the opening countdown for reduced motion. */
(function () {
  var d = document.documentElement;
  d.className = d.className.replace("no-js", "js");
  var rm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (rm) d.className += " no-boot";
})();
