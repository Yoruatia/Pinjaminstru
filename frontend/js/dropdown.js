/* ==========================================================
   DROPDOWN SERAGAM
   Mengganti tampilan <select> dengan daftar yang menampilkan
   maksimal 4 pilihan, sisanya digulir. Elemen <select> asli
   tetap ada (tersembunyi) sehingga nilai form dan kode lain
   tidak berubah. Berlaku sama di HP, tablet, dan desktop.
   ========================================================== */

(function () {
  const clean = text => String(text || "").replace(/\s+/g, " ").trim();
  const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
  let openInstance = null;

  function closeOpen() {
    if (openInstance) openInstance.close();
  }

  document.addEventListener("click", event => {
    if (openInstance && !openInstance.root.contains(event.target)) closeOpen();
  });

  function enhance(select) {
    if (select.dataset.dd || select.hasAttribute("data-native")) return;
    select.dataset.dd = "1";

    const root = document.createElement("div");
    root.className = "dd";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "dd-btn";
    button.setAttribute("aria-haspopup", "listbox");
    button.setAttribute("aria-expanded", "false");

    const label = document.createElement("span");
    label.className = "dd-label";
    button.appendChild(label);

    const list = document.createElement("ul");
    list.className = "dd-list";
    list.setAttribute("role", "listbox");
    list.hidden = true;
    list.tabIndex = -1;

    root.append(button, list);
    select.after(root);
    select.classList.add("dd-native");
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");

    let active = -1;

    function items() {
      return [...list.querySelectorAll(".dd-opt")];
    }

    function render() {
      const parts = [];

      [...select.children].forEach(node => {
        if (node.tagName === "OPTGROUP") {
          parts.push(`<li class="dd-group" role="presentation">${escapeText(node.label)}</li>`);
          [...node.children].forEach(opt => parts.push(optionHTML(opt)));
        } else if (node.tagName === "OPTION") {
          parts.push(optionHTML(node));
        }
      });

      list.innerHTML = parts.join("");

      const selected = select.options[select.selectedIndex];
      const hasValue = selected && selected.value !== "";

      label.textContent = selected ? clean(selected.textContent) : "";
      button.classList.toggle("is-placeholder", !hasValue);
      button.disabled = select.disabled;
      root.classList.toggle("is-disabled", select.disabled);
    }

    function optionHTML(opt) {
      // Pilihan kosong yang dinonaktifkan hanya dipakai sebagai placeholder.
      if (opt.disabled && opt.value === "") return "";

      const isSelected = opt.selected && opt.value !== "";

      return `<li class="dd-opt${isSelected ? " is-selected" : ""}" role="option"
        data-value="${escapeText(opt.value)}"
        aria-selected="${isSelected}"
        ${opt.disabled ? 'aria-disabled="true"' : ""}>${escapeText(clean(opt.textContent))}</li>`;
    }

    function escapeText(text) {
      return String(text ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
      })[char]);
    }

    function setActive(index, scroll = true) {
      const all = items().filter(li => li.getAttribute("aria-disabled") !== "true");

      items().forEach(li => li.classList.remove("is-active"));

      if (!all.length) return;

      active = Math.max(0, Math.min(index, all.length - 1));
      all[active].classList.add("is-active");

      if (scroll) {
        const el = all[active];

        if (el.offsetTop < list.scrollTop) {
          list.scrollTop = el.offsetTop - 4;
        } else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight) {
          list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight + 4;
        }
      }
    }

    function open() {
      if (select.disabled) return;

      closeOpen();
      list.hidden = false;
      button.setAttribute("aria-expanded", "true");
      root.classList.add("is-open");

      // Buka ke atas jika ruang di bawah layar tidak cukup.
      root.classList.remove("dd-up");
      const rect = button.getBoundingClientRect();
      const need = list.offsetHeight + 8;
      const below = window.innerHeight - rect.bottom;

      if (below < need && rect.top > below) root.classList.add("dd-up");

      const all = items().filter(li => li.getAttribute("aria-disabled") !== "true");
      const current = all.findIndex(li => li.classList.contains("is-selected"));

      setActive(current >= 0 ? current : 0);
      openInstance = api;
    }

    function close() {
      list.hidden = true;
      button.setAttribute("aria-expanded", "false");
      root.classList.remove("is-open");

      if (openInstance === api) openInstance = null;
    }

    function choose(li) {
      if (!li || li.getAttribute("aria-disabled") === "true") return;

      select.value = li.dataset.value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
      close();
      button.focus();
    }

    const api = { root, close, render };

    button.addEventListener("click", () => {
      list.hidden ? open() : close();
    });

    list.addEventListener("click", event => {
      choose(event.target.closest(".dd-opt"));
    });

    button.addEventListener("keydown", event => {
      const isOpen = !list.hidden;

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (!isOpen) { open(); return; }
        setActive(active + (event.key === "ArrowDown" ? 1 : -1));
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (!isOpen) { open(); return; }
        choose(items().filter(li => li.getAttribute("aria-disabled") !== "true")[active]);
      } else if (event.key === "Escape" && isOpen) {
        event.preventDefault();
        close();
      } else if (event.key === "Tab" && isOpen) {
        close();
      }
    });

    // Klik pada label membuka fokus ke tombol, bukan ke select tersembunyi.
    if (select.id) {
      document.querySelectorAll(`label[for="${select.id}"]`).forEach(lbl => {
        lbl.addEventListener("click", event => {
          event.preventDefault();
          button.focus();
        });
      });
    }

    // Sinkron saat kode lain mengubah isi atau nilai select.
    new MutationObserver(render).observe(select, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["disabled", "selected"]
    });

    Object.defineProperty(select, "value", {
      configurable: true,
      get() { return valueDesc.get.call(this); },
      set(value) { valueDesc.set.call(this, value); render(); }
    });

    select.addEventListener("change", render);

    if (select.form) {
      select.form.addEventListener("reset", () => setTimeout(render, 0));
    }

    select.focus = () => button.focus();

    render();
  }

  function enhanceAll() {
    document.querySelectorAll("select").forEach(enhance);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", enhanceAll);
  } else {
    enhanceAll();
  }
})();
