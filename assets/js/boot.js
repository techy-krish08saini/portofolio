/* Runs before first paint: marks JS as on, and decides whether to play the boot sequence. */
(function () {
  var d = document.documentElement;
  d.className = d.className.replace("no-js", "js");
  var rm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var seen = false;
  try { seen = sessionStorage.getItem("ks-boot") === "1"; } catch (e) {}
  if (rm || seen) d.className += " no-boot";
})();
