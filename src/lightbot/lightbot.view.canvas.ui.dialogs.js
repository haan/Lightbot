// Thin wrapper around native `<dialog>` for open/close + close-event wiring.
function getDialog(id) {
  var el = document.getElementById(id);
  if (!el) return null;
  if (typeof el.showModal !== "function") return null;
  return el;
}

function openDialog(id) {
  var dialog = getDialog(id);
  if (!dialog || dialog.open) return;
  var screen = document.querySelector(".lb-screen:not(.hidden)");
  if (!screen) return;

  // showModal enters the top layer, so its fixed bounds must follow the screen.
  function syncBounds() {
    var rect = screen.getBoundingClientRect();
    var viewport = window.visualViewport;
    var width = viewport ? viewport.width : window.innerWidth;
    var height = viewport ? viewport.height : window.innerHeight;
    var left = viewport ? viewport.offsetLeft : 0;
    var top = viewport ? viewport.offsetTop : 0;
    // Intersect the game with the visible viewport, including the on-screen keyboard.
    var x = width ? Math.max(rect.left, left) : rect.left;
    var y = height ? Math.max(rect.top, top) : rect.top;
    dialog.style.left = x + "px";
    dialog.style.top = y + "px";
    dialog.style.width = Math.max(0, (width ? Math.min(rect.left + rect.width, left + width) : rect.left + rect.width) - x) + "px";
    dialog.style.height = Math.max(0, (height ? Math.min(rect.top + rect.height, top + height) : rect.top + rect.height) - y) + "px";
  }
  syncBounds();
  dialog.showModal();
  // Focusing the dialog can scroll the page when the fixed game is larger than it.
  syncBounds();
  window.addEventListener("resize", syncBounds);
  window.addEventListener("scroll", syncBounds, true);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncBounds);
    window.visualViewport.addEventListener("scroll", syncBounds);
  }
  var observer = new ResizeObserver(syncBounds);
  observer.observe(screen);
  dialog.addEventListener("close", function () {
    window.removeEventListener("resize", syncBounds);
    window.removeEventListener("scroll", syncBounds, true);
    if (window.visualViewport) {
      window.visualViewport.removeEventListener("resize", syncBounds);
      window.visualViewport.removeEventListener("scroll", syncBounds);
    }
    observer.disconnect();
  }, { once: true });
}

function closeDialog(id) {
  var dialog = getDialog(id);
  if (!dialog) return;
  if (dialog.open) dialog.close();
}

export function createDialogs() {
  return {
    open: openDialog,
    close: closeDialog,
  };
}

export function initDialogs(params) {
  if (!params) return;
  var ui = params.ui;
  var achievements = params.achievements;
  if (!ui || !achievements) return;

  var levelComplete = getDialog("levelCompleteDialog");
  if (levelComplete) {
    levelComplete.addEventListener("close", function () {
      ui.showLevelSelectScreen();
    });
  }

  var achievementDialog = getDialog("achievementDialog");
  if (achievementDialog) {
    achievementDialog.addEventListener("close", function () {
      achievements.display();
    });
  }
}

