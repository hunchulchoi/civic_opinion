(function () {
  function arm(el) {
    if (el.hasAttribute("data-inview")) return;
    el.setAttribute("data-inview", "");
  }
  function watch(el) {
    if (el.hasAttribute("data-inview")) return;
    var rect = el.getBoundingClientRect();
    var vh = window.innerHeight || document.documentElement.clientHeight;
    if (rect.top < vh && rect.bottom > 0) {
      arm(el);
      return;
    }
    var io = new IntersectionObserver(
      function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            arm(entries[i].target);
            io.unobserve(entries[i].target);
          }
        }
      },
      { threshold: 0 },
    );
    io.observe(el);
  }
  function scan() {
    document.querySelectorAll("[data-inview-root]").forEach(watch);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", scan);
  } else {
    scan();
  }
  new MutationObserver(scan).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
})();
