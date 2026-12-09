// Drag/drop editor for the program: uses SortableJS and persists per-level state to localStorage.
import Sortable from "sortablejs";

// Mouse users can keep dragging the row. Touch users scroll it unless they grab the grip.
export function filterProgramDrag(event) {
  // Sortable's second argument is the enclosing <li>, not the element touched.
  var target = event.target;
  if (!target || !target.closest) return true;
  if (target.closest("input, button, .lb-repeat-count")) return true;
  var isTouch = event.pointerType === "touch" || Boolean(event.touches);
  return isTouch && !target.closest(".lb-drag-handle");
}

export function createEditor(params) {
  if (!params) throw new Error("createEditor: missing params");
  var map = params.map;
  var instructions = params.instructions;
  var storage = params.storage || localStorage;
  var PROGRAM_STORAGE_PREFIX = "lightbot_program_level_";
  var PROGRAM_STORAGE_VERSION = 1;
  if (!map) throw new Error("createEditor: missing map");
  if (!instructions) throw new Error("createEditor: missing instructions");

  function forEachNode(list, fn) {
    if (!list) return;
    for (var i = 0; i < list.length; i++) fn(list[i], i);
  }

  function getMainProgramList() {
    // main program list only (not nested repeat bodies).
    var container = document.getElementById("programContainer");
    if (!container) return null;
    return container.querySelector(".game-program-body > .droppable > ul");
  }

  function getAllProgramLists() {
    return document.querySelectorAll("#programContainer ul");
  }

  function getStorageKey() {
    // per-level storage key for the player's program.
    return PROGRAM_STORAGE_PREFIX + map.getLevelNumber();
  }

  function getListItems(listEl) {
    var items = [];
    if (listEl && listEl.children) {
      for (var i = 0; i < listEl.children.length; i++) {
        var child = listEl.children[i];
        if (child && child.tagName === "LI") items.push(child);
      }
    }
    return items;
  }

  function normalizeRepeatCount(value) {
    // keep repeat counts in a safe, UI-friendly range.
    var parsed = parseInt(value, 10);
    if (!isFinite(parsed)) return 2;
    if (parsed < 1) return 1;
    if (parsed > 99) return 99;
    return parsed;
  }

  function getInstructionTemplate(type) {
    // clone from the palette so labels stay localized and markup stays consistent.
    var list = document.querySelector("#instructionsContainer ul");
    if (!list) return null;
    var p = list.querySelector("p." + type);
    if (!p || !p.closest) return null;
    return p.closest("li");
  }

  function cloneInstructionTemplate(type) {
    var source = getInstructionTemplate(type);
    return source ? source.cloneNode(true) : null;
  }

  function getProgramDataFromItems(sourceItems) {
    // serialize the DOM instruction list into JSON-friendly data.
    var out = [];

    for (var i = 0; i < sourceItems.length; i++) {
      var li = sourceItems[i];
      if (!li || !li.querySelector) continue;

      var p = li.querySelector("p");
      if (!p || !p.classList) continue;

      if (p.classList.contains("walk")) {
        out.push({ type: "walk" });
      } else if (p.classList.contains("jump")) {
        out.push({ type: "jump" });
      } else if (p.classList.contains("light")) {
        out.push({ type: "light" });
      } else if (p.classList.contains("turnLeft")) {
        out.push({ type: "turnLeft" });
      } else if (p.classList.contains("turnRight")) {
        out.push({ type: "turnRight" });
      } else if (p.classList.contains("repeat")) {
        var input = li.querySelector('input[type="number"]');
        var count = normalizeRepeatCount(input ? input.value : 2);
        var bodyUl = li.querySelector(".lb-repeat-body ul");
        var bodyItems = getListItems(bodyUl);
        // recurse into the repeat body.
        var body = getProgramDataFromItems(bodyItems);
        out.push({ type: "repeat", count: count, body: body });
      }
    }

    return out;
  }

  function getProgramDataFromList(listEl) {
    return getProgramDataFromItems(getListItems(listEl));
  }

  function buildProgramListFromData(listEl, data) {
    // rebuild the DOM from stored program data (including nested repeats).
    if (!listEl || !Array.isArray(data)) return;
    for (var i = 0; i < data.length; i++) {
      var entry = data[i] || {};
      var type = entry.type || entry.name;
      if (typeof type !== "string") continue;

      var li = cloneInstructionTemplate(type);
      if (!li) continue;

      if (type === "repeat") {
        var input = li.querySelector('input[type="number"]');
        var count = normalizeRepeatCount(entry.count != null ? entry.count : entry.counter);
        if (input) {
          input.value = String(count);
          input.setAttribute("value", String(count));
        }

        var bodyUl = li.querySelector(".lb-repeat-body ul");
        if (bodyUl) {
          bodyUl.textContent = "";
          buildProgramListFromData(bodyUl, Array.isArray(entry.body) ? entry.body : []);
        }
      }

      listEl.appendChild(li);
    }
  }

  function parseStoredProgram(raw) {
    if (!raw) return null;
    var trimmed = String(raw).trim();
    if (!trimmed) return null;

    // only accept json payloads; legacy html is treated as invalid.
    var parsed = null;
    try {
      parsed = JSON.parse(trimmed);
    } catch (e) {
      parsed = null;
    }

    if (Array.isArray(parsed)) {
      // legacy json array format (pre-versioning).
      return { program: parsed, version: PROGRAM_STORAGE_VERSION, migrated: false };
    }
    if (parsed && typeof parsed === "object" && Array.isArray(parsed.program)) {
      return { program: parsed.program, version: parsed.version || PROGRAM_STORAGE_VERSION, migrated: false };
    }

    return null;
  }

  function addClassAllProgramLists(className) {
    var lists = getAllProgramLists();
    forEachNode(lists, function (el) {
      if (el && el.classList) el.classList.add(className);
    });
  }

  function clearDropHover(exceptEl) {
    var hovered = document.querySelectorAll("#programContainer ul.lb-drop-hover");
    forEachNode(hovered, function (el) {
      if (el !== exceptEl && el.classList) el.classList.remove("lb-drop-hover");
    });
  }

  function clearInsertionMarker() {
    document.querySelectorAll("#programContainer .lb-drop-before, #programContainer .lb-drop-after").forEach(function (item) {
      item.classList.remove("lb-drop-before", "lb-drop-after");
    });
  }

  var activeDrag = null;

  function suppressCancelledReleaseClick() {
    // The physical release can still generate a click after Escape has ended
    // Sortable's drag. Ignore that click, but allow a new gesture or keyboard click.
    function clear() {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("pointerdown", clear, true);
      document.removeEventListener("touchstart", clear, true);
    }
    function onClick(event) {
      clear();
      if (event.detail === 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    document.addEventListener("click", onClick, true);
    document.addEventListener("pointerdown", clear, true);
    document.addEventListener("touchstart", clear, true);
  }

  function cancelDragOnEscape(event) {
    if (event.key !== "Escape" || !activeDrag) return;
    event.preventDefault();
    event.stopPropagation();
    var drag = activeDrag;
    // Sortable moves the real node during a fallback drag. Put it back before
    // ending the gesture so its add/update/remove handlers cannot save a move.
    if (Sortable.clone) Sortable.clone.remove();
    drag.from.insertBefore(drag.item, drag.nextSibling);
    // Use the same public DOM cancellation events that release touch drags.
    // Sortable listens for pointercancel, or touchcancel in Safari/WebKit.
    document.dispatchEvent(new Event("pointercancel", { cancelable: true }));
    document.dispatchEvent(new Event("touchcancel", { cancelable: true }));
    if (drag.scroll) {
      drag.scroll.scrollTop = drag.scrollTop;
      drag.scroll.scrollLeft = drag.scrollLeft;
    }
    suppressCancelledReleaseClick();
  }

  function dragOptions() {
    return {
      draggable: "li",
      handle: "p",
      filter: "input, .lb-repeat-count, .lb-instruction-delete",
      preventOnFilter: false,
      delay: 180,
      delayOnTouchOnly: true,
      touchStartThreshold: 4,
      // Keep touch cancellation on Sortable's cleanup path, including Firefox
      // and hybrid devices where native HTML dragging is also available.
      forceFallback: true,
      // The hold delay alone must not turn a slightly unsteady tap into a drag.
      fallbackTolerance: 6,
      emptyInsertThreshold: 12,
      swapThreshold: 0.5,
      animation: window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 150,
      dragClass: "lb-dragging",
      ghostClass: "sortable-ghost",
      chosenClass: "sortable-chosen",
      fallbackClass: "lb-drag-preview",
      fallbackOnBody: true,
      scroll: document.querySelector(".game-program-scroll"),
      bubbleScroll: false,
      scrollSensitivity: 48,
      scrollSpeed: 10,
      onStart: function (event) {
        var scroll = document.querySelector(".game-program-scroll");
        activeDrag = { item: event.item, from: event.from, nextSibling: event.item.nextSibling,
          scroll: scroll, scrollTop: scroll ? scroll.scrollTop : 0, scrollLeft: scroll ? scroll.scrollLeft : 0 };
        document.addEventListener("keydown", cancelDragOnEscape, true);
        addClassAllProgramLists("lb-drop-active");
      },
      onEnd: function (event) {
        document.removeEventListener("keydown", cancelDragOnEscape, true);
        activeDrag = null;
        var cancelled = event.originalEvent && /^(pointercancel|touchcancel)$/.test(event.originalEvent.type);
        editor._suppressClickUntil = cancelled ? 0 : Date.now() + 300;
        clearInsertionMarker();
        forEachNode(getAllProgramLists(), function (el) {
          el.classList.remove("lb-drop-active", "lb-drop-hover");
        });
        if (cancelled) {
          // Sortable 1.15 retains its one-click suppression after a cancelled
          // fallback drag, although cancellation produces no compatibility click.
          // Consume it on the document itself, without activating any UI control,
          // so the player's next real tap is not swallowed (notably in Firefox).
          document.dispatchEvent(new Event("click", { cancelable: true }));
        }
      },
      onMove: function (event) {
        clearInsertionMarker();
        if (!event.to) return;
        clearDropHover(event.to);
        event.to.classList.add("lb-drop-hover");
        if (event.related && event.related !== event.to && event.related !== event.dragged) {
          event.related.classList.add(event.willInsertAfter ? "lb-drop-after" : "lb-drop-before");
        }
      },
    };
  }

  var editor = {
    _instructionSortable: null,
    _programSortables: [],
    _executing: false,
    _activeRow: null,
    _suppressClickUntil: 0,

    _prepareProgramRows: function () {
      document.querySelectorAll("#programContainer .lb-instruction-row").forEach(function (row) {
        // Palette rows add commands; program rows are drag handles with their own controls.
        row.removeAttribute("role");
        row.removeAttribute("tabindex");
      });
    },

    setExecuting: function (executing) {
      this._executing = executing;
      var palette = document.getElementById("instructionsContainer");
      var program = getMainProgramList();
      if (palette) palette.inert = executing;
      if (program) program.inert = executing;
      if (this._instructionSortable) this._instructionSortable.option("disabled", executing);
      this._programSortables.forEach(function (sortable) { sortable.option("disabled", executing); });
      if (!executing) {
        this._activeRow = null;
        document.querySelectorAll("#programContainer .is-active").forEach(function (row) {
          row.classList.remove("is-active");
          row.removeAttribute("aria-current");
        });
      }
    },

    highlightInstruction: function (instruction) {
      if (this._activeRow) {
        this._activeRow.classList.remove("is-active");
        this._activeRow.removeAttribute("aria-current");
      }
      var row = instruction && instruction.sourceElement;
      this._activeRow = row || null;
      if (!row) return;
      row.classList.add("is-active");
      row.setAttribute("aria-current", "step");
      var scrollBox = document.querySelector(".game-program-scroll");
      if (scrollBox) {
        var bounds = scrollBox.getBoundingClientRect();
        var rowBounds = row.getBoundingClientRect();
        if (rowBounds.bottom > bounds.bottom - 8) scrollBox.scrollTop += rowBounds.bottom - bounds.bottom + 8;
        if (rowBounds.top < bounds.top + 8) scrollBox.scrollTop -= bounds.top - rowBounds.top + 8;
      }
    },

    _normalizeRepeatRows: function (root) {
      // ensure repeat label + count are grouped after drag/restore.
      var scope = root || document;
      var rows = scope.querySelectorAll("p.repeat.lb-instruction-row");

      forEachNode(rows, function (row) {
        if (!row || !row.children) return;

        for (var i = 0; i < row.children.length; i++) {
          if (row.children[i].classList && row.children[i].classList.contains("lb-repeat-left")) return;
        }

        var label = null;
        var count = null;
        var deleteBtn = null;
        for (var j = 0; j < row.children.length; j++) {
          var child = row.children[j];
          if (!child || !child.classList) continue;
          if (child.classList.contains("lb-instruction-label")) label = child;
          if (child.classList.contains("lb-repeat-count")) count = child;
          if (child.classList.contains("lb-instruction-delete")) deleteBtn = child;
        }

        if (!label || !count) return;

        var left = document.createElement("span");
        left.className = "lb-repeat-left";
        left.appendChild(label);
        left.appendChild(count);

        if (deleteBtn) {
          row.insertBefore(left, deleteBtn);
        } else if (row.firstChild) {
          row.insertBefore(left, row.firstChild);
        } else {
          row.appendChild(left);
        }
      });
    },

    getProgramInstructions: function () {
      var list = getMainProgramList();
      return this.getInstructions(getListItems(list));
    },

    initEditor: function () {
      var container = document.getElementById("programContainer");
      if (!container) return;

      var palette = document.getElementById("instructionsContainer");
      var lastPalettePointerType = "";
      var touchClickSeen = false;
      function addFromPalette(e) {
        if (editor._executing || Date.now() < editor._suppressClickUntil) return;
        if (e.target.closest("input, button")) return;
        var row = e.target.closest(".lb-instruction-row");
        if (!row || !palette.contains(row)) return;
        if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
        if (e.type === "click") {
          if (e.pointerType === "touch") touchClickSeen = true;
          // Firefox Responsive Design Mode can insert a mouse click between
          // two touch clicks without a mouse pointerdown (Mozilla bug 1680414).
          // Require a typed touch click first: WebKit's legitimate touch clicks
          // can be mouse-typed. Real mouse gestures and keyboard clicks still work.
          else if (e.pointerType === "mouse" && e.detail > 0 &&
                   lastPalettePointerType === "touch" && touchClickSeen) return;
        }
        e.preventDefault();
        var list = getMainProgramList();
        if (!list) return;
        var item = row.closest("li").cloneNode(true);
        list.appendChild(item);
        editor._prepareProgramRows();
        editor.makeDroppable();
        editor.saveProgram();
        var scrollBox = list.parentElement;
        scrollBox.scrollTop = scrollBox.scrollHeight;
      }
      if (palette) {
        palette.addEventListener("pointerdown", function (e) {
          lastPalettePointerType = e.pointerType;
        }, true);
        palette.addEventListener("click", addFromPalette);
        palette.addEventListener("keydown", addFromPalette);
      }

      // persist repeat count changes.
      container.addEventListener("change", function (e) {
        if (editor._executing) return;
        var t = e.target;
        if (!t) return;
        if (t.tagName === "INPUT" && t.type === "number") {
          t.value = String(normalizeRepeatCount(t.value));
          editor.saveProgram();
        }
      });

      // handle remove buttons inside the program.
      container.addEventListener("click", function (e) {
        if (editor._executing) return;
        var target = e.target;
        if (!target || !target.closest) return;
        var stepButton = target.closest("[data-repeat-step]");
        if (stepButton && container.contains(stepButton)) {
          var count = stepButton.closest(".lb-repeat-count").querySelector("input");
          count.value = String(normalizeRepeatCount(normalizeRepeatCount(count.value) + Number(stepButton.getAttribute("data-repeat-step"))));
          editor.saveProgram();
          return;
        }
        var btn = target.closest(".lb-instruction-delete");
        if (!btn || !container.contains(btn)) return;
        var li = btn.closest("li");
        if (li) li.remove();
        editor._cleanupProgramSortables();
        editor.saveProgram();
      });

      editor.makeDroppable();
    },

    saveProgram: function () {
      this._prepareProgramRows();
      var mainProgramList = getMainProgramList();
      if (!mainProgramList) return;

      var program = getProgramDataFromList(mainProgramList);
      var key = getStorageKey();

      if (!program.length) {
        // drop empty programs to keep storage tidy.
        storage.removeItem(key);
        return;
      }

      storage.setItem(
        key,
        JSON.stringify({
          version: PROGRAM_STORAGE_VERSION,
          program: program,
        })
      );
    },

    loadProgram: function () {
      var mainProgramList = getMainProgramList();
      if (!mainProgramList) return;

      var key = getStorageKey();
      var saved = storage.getItem(key);
      if (!saved) return;

      var parsed = parseStoredProgram(saved);
      if (!parsed) {
        // legacy html or corrupt data: wipe the program for this level.
        storage.removeItem(key);
        return;
      }
      if (!parsed.program || !parsed.program.length) return;

      // rebuild the dom from templates so translations match the current language.
      buildProgramListFromData(mainProgramList, parsed.program);

      // Strip any transient drag/drop CSS classes so the restored DOM isn't "stuck" in a drag state.
      var classesToRemove = ["lb-drop-active", "lb-drop-hover", "lb-drop-before", "lb-drop-after", "sortable-ghost", "sortable-chosen", "lb-dragging"];
      var targets = [mainProgramList];
      var descendants = mainProgramList.querySelectorAll("*");
      for (var i = 0; i < descendants.length; i++) targets.push(descendants[i]);

      for (var t = 0; t < targets.length; t++) {
        var el = targets[t];
        if (!el || !el.classList) continue;
        for (var c = 0; c < classesToRemove.length; c++) el.classList.remove(classesToRemove[c]);
      }

      var placeholders = document.querySelectorAll("#programContainer li.placeholder");
      forEachNode(placeholders, function (li) { li.remove(); });

      this._normalizeRepeatRows(document.getElementById("programContainer"));
      this._prepareProgramRows();
      this.makeDroppable();
    },

    _cleanupProgramSortables: function () {
      // destroy Sortable instances for lists that were removed from the DOM.
      var kept = [];
      for (var i = 0; i < this._programSortables.length; i++) {
        var instance = this._programSortables[i];
        if (!instance || !instance.el) continue;
        if (!document.body.contains(instance.el)) {
          try { instance.destroy(); } catch (e) { }
          continue;
        }
        kept.push(instance);
      }
      this._programSortables = kept;
    },

    _ensureInstructionSortable: function () {
      if (this._instructionSortable) return;

      // instructions palette is clone-only; never reorders.
      var instructionList = document.querySelector("#instructionsContainer ul");
      if (!instructionList) return;

      this._instructionSortable = Sortable.create(instructionList, Object.assign(dragOptions(), {
        group: {
          name: "lightbot-instructions",
          pull: "clone",
          put: false,
        },
        sort: false,
      }));
    },

    _ensureProgramSortables: function (rootEl) {
      // attach Sortable to each program list (main + nested repeats).
      var lists = [];
      if (rootEl) {
        if (rootEl.tagName && rootEl.tagName.toLowerCase() === "ul") {
          lists = [rootEl];
        } else if (rootEl.querySelectorAll) {
          lists = rootEl.querySelectorAll("ul");
        }
      } else {
        lists = document.querySelectorAll("#programContainer ul");
      }

      var self = this;
      forEachNode(lists, function (listEl) {
        if (!listEl || !listEl.parentNode) return;
        if (!listEl.closest || !listEl.closest("#programContainer")) return;
        if (listEl._lightbotSortable) return;

        listEl._lightbotSortable = Sortable.create(listEl, Object.assign(dragOptions(), {
          group: {
            name: "lightbot-program",
            pull: true,
            put: ["lightbot-program", "lightbot-instructions"],
          },
          sort: true,
          direction: "vertical",
          filter: filterProgramDrag,
          onAdd: function (evt) {
            // repeats can introduce nested program lists on drop.
            if (evt.item && evt.item.querySelector && evt.item.querySelector("div.droppable ul")) {
              self._ensureProgramSortables(evt.item);
            }

            // Keep the drop position visible; auto-scroll already followed the finger.
            self.saveProgram();
          },
          onUpdate: function () {
            self.saveProgram();
          },
          onRemove: function () {
            self.saveProgram();
          },
        }));

        self._programSortables.push(listEl._lightbotSortable);
      });
    },

    makeDroppable: function () {
      this._cleanupProgramSortables();
      this._ensureInstructionSortable();
      this._ensureProgramSortables();
    },

    getInstructions: function (sourceItems) {
      // convert DOM instructions into bot instruction instances.
      var out = [];

      for (var i = 0; i < sourceItems.length; i++) {
        var li = sourceItems[i];
        if (!li || !li.querySelector) continue;

        var p = li.querySelector("p");
        if (!p || !p.classList) continue;

        var previousLength = out.length;

        if (p.classList.contains("walk")) {
          out.push(new instructions.WalkInstruction());
        } else if (p.classList.contains("jump")) {
          out.push(new instructions.JumpInstruction());
        } else if (p.classList.contains("light")) {
          out.push(new instructions.LightInstruction());
        } else if (p.classList.contains("turnLeft")) {
          out.push(new instructions.TurnLeftInstruction());
        } else if (p.classList.contains("turnRight")) {
          out.push(new instructions.TurnRightInstruction());
        } else if (p.classList.contains("repeat")) {
          var input = li.querySelector('input[type="number"]');
          var counter = normalizeRepeatCount(input ? input.value : 2);
          var bodyUl = li.querySelector(".lb-repeat-body ul");
          var bodyLis = [];
          if (bodyUl && bodyUl.children) {
            for (var j = 0; j < bodyUl.children.length; j++) {
              var bChild = bodyUl.children[j];
              if (bChild && bChild.tagName === "LI") bodyLis.push(bChild);
            }
          }
          var body = editor.getInstructions(bodyLis);
          out.push(new instructions.RepeatInstruction(counter, body));
        }
        // Execution clones retain this reference, including instructions inside repeats.
        // Persistence serializes only command data, never DOM references.
        if (out.length > previousLength) out[out.length - 1].sourceElement = p;
      }
      return out;
    },
  };

  return editor;
}
