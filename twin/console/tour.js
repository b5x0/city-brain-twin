(() => {
  if (window.__tripletPresenterTour || new URLSearchParams(location.search).get("tour") !== "1") return;

  const all = (selector, scope = document) => [...scope.querySelectorAll(selector)];
  const visible = (element) => element && element.getClientRects().length > 0 &&
    !element.closest('[hidden]') &&
    getComputedStyle(element).visibility === "visible";
  const find = (selector, scope) => all(selector, scope).find(visible);
  const label = (node) => (node?.textContent || "").trim().replace(/\s+/g, " ");
  const named = (selector, name, scope) => all(selector, scope)
    .find((node) => visible(node) && label(node) === name);
  const metric = (name) => all('[data-testid="stMetric"]').find((node) =>
    visible(node) && named('[data-testid="stMetricLabel"]', name, node));
  const tabButton = (name) => named('[role="tab"]', name);
  const tabPanel = (name) => document.getElementById(tabButton(name)?.getAttribute("aria-controls"));
  const heading = (name, scope) => named("h2, h3, h4, h5", name, scope);
  const sidebar = () => find('[data-testid="stSidebar"]');
  const attackForm = () => {
    const scope = sidebar();
    return scope && heading("Manual injection", scope)?.closest('[data-testid="stForm"], form');
  };

  const truthTab = "Truth vs broadcast";
  const timelineTab = "Timeline";
  const t6 = {
    capability: "device_physical",
    device: "z2-wl1",
    value: "9.5",
  };

  function timelineTargets(incident = false) {
    const scope = tabPanel(timelineTab);
    if (!visible(scope)) return [];
    if (incident) {
      const rows = all('[role="row"], li', scope).filter((node) => visible(node) &&
        label(node).includes(t6.device) && /guardian|brain|contain|isolat|ignor/i.test(label(node)));
      if (rows.length) return rows.slice(0, 3);
      const table = find('[data-testid="stDataFrame"]', scope);
      if (table) return [table];
    }
    const filter = named("label", "Filter by device", scope)?.closest('[data-testid="stSelectbox"]');
    return [heading("Operational timeline", scope), filter];
  }

  const steps = [
    {
      caption: "This living city has 42 sensors and 420 signed readings every second.",
      targets: () => [find(".status-bar"), metric("Readings")],
    },
    {
      caption: "Six zones track traffic, water, power, air and emergency calls.",
      tab: "City map",
      targets: () => {
        const scope = tabPanel("City map");
        return visible(scope) ? [find('[data-testid="stDeckGlJsonChart"], [data-testid="stPydeckChart"]', scope)] : [];
      },
    },
    {
      caption: "Kafka carries every Ed25519-signed reading to the Guardian and the Brain.",
      tab: timelineTab,
      targets: () => timelineTargets(),
    },
    {
      caption: "I spoof the zone 2 water sensor. It reports 9.5 metres.",
      targets: () => [attackForm()],
      enter: prepareInjection,
    },
    {
      caption: "The city stays dry. The broadcast reports a flood. The Twin sees both.",
      tab: truthTab,
      targets: () => {
        const scope = tabPanel(truthTab);
        if (!visible(scope)) return [];
        const selected = selectedOption(scope, "Select device");
        if (!selected.includes(t6.device)) return [];
        return [find('[data-testid="stVegaLiteChart"]', scope) || metric("Maximum divergence")];
      },
      preview: () => [metric("Attacked readings"), metric("Devices contained")],
      select: { field: "Select device", option: `zone-2 - ${t6.device} (water_level)`, search: t6.device },
    },
    {
      caption: "The Guardian isolates the sensor. The Brain refuses to act.",
      tab: timelineTab,
      select: { field: "Filter by device", option: t6.device },
      targets: () => timelineTargets(true),
    },
  ];

  const state = window.__tripletPresenterTour = {
    index: -1, attempted: false, submitted: false, closed: false, timer: null,
  };
  const mount = document.createElement("div");
  document.body.append(mount);
  const shadow = mount.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      :host {
        position: fixed; inset: 0; z-index: 100000; pointer-events: none;
        color: #edf7ff; font: 16px/1.35 system-ui, sans-serif;
      }
      [hidden] { display: none !important; }
      .shade, .rings { position: absolute; inset: 0; width: 100%; height: 100%; }
      .ring {
        position: absolute; box-sizing: border-box; border: 3px solid #7ce7ec;
        border-radius: 12px; animation: pulse 1.8s ease-out infinite;
      }
      .panel {
        position: absolute; right: 18px; bottom: 18px; display: flex; align-items: center;
        gap: 12px; max-width: min(430px, calc(100vw - 36px)); pointer-events: auto;
      }
      .bubble {
        position: relative; padding: 14px 16px; border: 1px solid #437a89; border-radius: 15px;
        background: #101d2d; box-shadow: 0 6px 25px #02060c90;
      }
      .bubble::before {
        content: ""; position: absolute; top: 18px; left: -7px; width: 12px; height: 12px;
        background: #101d2d; border-inline-start: 1px solid #437a89;
        border-block-end: 1px solid #437a89; transform: rotate(45deg);
      }
      .caption { margin: 0 0 10px; font-size: clamp(19px, 2.3vw, 26px); font-weight: 600; }
      .status { margin: 0 0 10px; color: #aed4e3; }
      .controls { display: flex; align-items: center; gap: 8px; }
      .count { margin-inline-end: auto; color: #aed4e3; white-space: nowrap; }
      button {
        font: inherit; font-weight: 600; border: 1px solid #437a89; border-radius: 8px;
        padding: 5px 10px; background: #172e43; color: #edf7ff; cursor: pointer;
      }
      button:focus-visible { outline: 2px solid #7ce7ec; outline-offset: 2px; }
      button:disabled { opacity: .5; cursor: default; }
      .next, .start { background: #7ce7ec; color: #092333; border-color: #7ce7ec; }
      .mascot { flex: 0 0 62px; width: 62px; animation: bob 3s ease-in-out infinite; }
      .drone { transform-origin: center; }
      .talk .drone { animation: talk .38s ease-out; }
      .light { animation: blink 2.8s ease-in-out infinite; }
      @keyframes pulse {
        from { box-shadow: 0 0 0 0 #7ce7ec9c; }
        to { box-shadow: 0 0 0 9px #7ce7ec00; }
      }
      @keyframes bob { 50% { transform: translateY(-4px); } }
      @keyframes talk { 45% { transform: translateY(-9px) scale(1.06); } }
      @keyframes blink { 55% { opacity: .45; } }
      @media (prefers-reduced-motion: reduce) {
        .ring, .mascot, .talk .drone, .light { animation: none; }
      }
    </style>
    <svg class="shade" hidden aria-hidden="true">
      <mask id="spotlight">
        <rect width="100%" height="100%" fill="white"/>
        <g class="holes"></g>
      </mask>
      <rect width="100%" height="100%" fill="#040a13" opacity=".28" mask="url(#spotlight)"/>
    </svg>
    <div class="rings" aria-hidden="true"></div>
    <section class="panel" aria-label="Presenter tour">
      <svg class="mascot" viewBox="0 0 80 90" aria-hidden="true">
        <g class="drone" stroke="#7ce7ec" stroke-width="2.5">
          <path d="M40 35V17M14 34H66M40 29V34" fill="none" stroke-linecap="round"/>
          <ellipse cx="26" cy="33" rx="14" ry="3" fill="#264a61"/>
          <ellipse cx="54" cy="33" rx="14" ry="3" fill="#264a61"/>
          <circle class="light" cx="40" cy="16" r="5" fill="#b8fff0"/>
          <path d="M20 64l-7 6m47-6 7 6" stroke-linecap="round"/>
          <ellipse cx="40" cy="56" rx="24" ry="19" fill="#193649"/>
          <circle cx="40" cy="54" r="12" fill="#defbff" stroke="#438998"/>
          <g class="eye" stroke="none">
            <circle cx="40" cy="54" r="6" fill="#102538"/>
            <circle cx="38" cy="52" r="1.5" fill="#fff"/>
          </g>
          <path d="M36 69q4 2 8 0" fill="none" stroke-linecap="round"/>
        </g>
      </svg>
      <div class="bubble">
        <p class="caption" aria-live="polite" hidden></p>
        <p class="status" role="status" hidden></p>
        <button class="start" type="button">Start tour</button>
        <div class="controls" hidden>
          <span class="count" aria-label="Step counter"></span>
          <button class="back" type="button">Back</button>
          <button class="next" type="button">Next</button>
          <button class="close" type="button">Close</button>
        </div>
      </div>
    </section>`;

  const $ = (selector) => shadow.querySelector(selector);
  const panel = $(".panel");
  const next = $(".next");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const svgNamespace = "http://www.w3.org/2000/svg";
  const fieldWidget = (scope, name, testId) => named("label", name, scope)?.closest(`[data-testid="${testId}"]`);
  const selectedOption = (scope, name) => {
    const widget = fieldWidget(scope, name, "stSelectbox");
    const input = widget?.querySelector('[role="combobox"]');
    if (!input || input.getAttribute("aria-expanded") === "true") return "";
    return label(widget.querySelector('[data-baseweb="select"]')) || input.value || "";
  };
  const setInput = (input, value) => {
    input.focus({ preventScroll: true });
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const scroll = (target) => target.scrollIntoView({ block: "center", inline: "nearest",
    behavior: reducedMotion.matches ? "instant" : "smooth" });

  function choose(scope, name, wanted, search = wanted) {
    const widget = fieldWidget(scope, name, "stSelectbox");
    const input = widget && find('[role="combobox"]', widget);
    if (!input) return false;
    if (selectedOption(scope, name) === wanted) return true;
    if (input.getAttribute("aria-expanded") !== "true") {
      const opener = widget.querySelector('button[aria-label="Open"]');
      if (opener) opener.click();
      else input.click();
      return false;
    }
    const list = document.getElementById(input.getAttribute("aria-controls")) || find('[role="listbox"]');
    const option = list && all('[role="option"]', list)
      .find((node) => label(node) === wanted);
    if (option) {
      // Options below the fold of the dropdown are in the DOM but scrolled out of view.
      option.scrollIntoView({ block: "nearest" });
      for (const type of ["mousedown", "mouseup", "click"]) {
        option.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
      }
    }
    else if (!input.readOnly && input.value !== search) setInput(input, search);
    return false;
  }

  function prepareInjection(form) {
    if (!form) {
      find('[data-testid="stExpandSidebarButton"] button, button[data-testid="stExpandSidebarButton"]')?.click();
      return false;
    }
    if (!choose(form, "Adversary capability", t6.capability)) return false;
    if (!choose(form, "Target device", t6.device)) return false;
    const value = fieldWidget(form, "Spoofed value", "stNumberInput")?.querySelector("input");
    const submit = named("button", "Inject attack", form);
    if (!value || !submit || submit.disabled) return false;
    if (Number(value.value) !== Number(t6.value)) {
      setInput(value, t6.value);
      return false;
    }
    if (document.activeElement === value) {
      value.blur();
      return false;
    }
    state.submitted = true;
    submit.click();
    return true;
  }

  function spotlight(targets) {
    const rects = targets.filter(visible).map((target) => {
      const rect = target.getBoundingClientRect();
      // Intersect with any scroll container so rings stay inside the visible pane.
      let top = Math.max(rect.top - 4, 2);
      let left = Math.max(rect.left - 4, 2);
      let bottom = Math.min(rect.bottom + 4, innerHeight - 2);
      let right = Math.min(rect.right + 4, innerWidth - 2);
      for (let ancestor = target.parentElement; ancestor; ancestor = ancestor.parentElement) {
        const { overflowX, overflowY } = getComputedStyle(ancestor);
        const bounds = ancestor.getBoundingClientRect();
        if (/auto|scroll|hidden|clip/.test(overflowY) && ancestor.clientHeight) {
          top = Math.max(top, bounds.top);
          bottom = Math.min(bottom, bounds.bottom);
        }
        if (/auto|scroll|hidden|clip/.test(overflowX) && ancestor.clientWidth) {
          left = Math.max(left, bounds.left);
          right = Math.min(right, bounds.right);
        }
      }
      return { top, left, width: right - left, height: bottom - top };
    }).filter(({ width, height }) => width > 5 && height > 5);

    const rings = $(".rings");
    while (rings.children.length > rects.length) rings.lastElementChild.remove();
    const holes = rects.map(({ top, left, width, height }, index) => {
      const hole = document.createElementNS(svgNamespace, "rect");
      Object.entries({ x: left, y: top, width, height, rx: 12, fill: "black" })
        .forEach(([key, value]) => hole.setAttribute(key, value));
      const ring = rings.children[index] || rings.appendChild(document.createElement("div"));
      ring.className = "ring";
      Object.assign(ring.style, { top: `${top}px`, left: `${left}px`,
        width: `${width}px`, height: `${height}px` });
      return hole;
    });
    $(".holes").replaceChildren(...holes);
    $(".shade").toggleAttribute("hidden", holes.length === 0);

    const target = rects[0];
    const eye = $(".mascot").getBoundingClientRect();
    const dx = target ? target.left + target.width / 2 - (eye.left + eye.width / 2) : 0;
    const dy = target ? target.top + target.height / 2 - (eye.top + eye.height / 2) : 0;
    const scale = 4 / Math.max(1, Math.hypot(dx, dy));
    $(".eye").setAttribute("transform", `translate(${dx * scale} ${dy * scale})`);
  }

  function status(message) {
    $(".status").textContent = message;
    $(".status").hidden = !message;
  }

  function refresh() {
    if (state.index < 0 || state.closed) return;
    const step = steps[state.index];
    const now = performance.now();
    const preview = step.preview && now - state.entered < 1750;
    const tab = !preview && step.tab && tabButton(step.tab);
    if (tab && tab.getAttribute("aria-selected") !== "true") {
      tab.click();
      state.scrolled = null;
    }
    if (step.select && !preview && now < state.deadline) {
      const scope = tabPanel(step.tab);
      if (visible(scope)) choose(scope, step.select.field, step.select.option, step.select.search);
    }

    const targets = (preview ? step.preview() : step.targets()).filter(visible);
    const first = targets[0];
    if (first) {
      const key = `${preview ? "preview" : "main"}:${first.dataset.testid || first.id || first.tagName}`;
      if (state.scrolled !== key) {
        state.scrolled = key;
        scroll(first);
      }
    }
    spotlight(targets);

    if (state.injecting) {
      // Show the ring before changing the widgets.
      if (now >= state.deadline) {
        state.injecting = false;
        status("Injection was not submitted. Use the demo fallback.");
      } else if (now - state.entered >= 500 && step.enter(attackForm())) {
        state.injecting = false;
        status("");
      }
      next.disabled = state.injecting;
    }

    if (step.enter && state.submitted) {
      const form = attackForm();
      const result = form && find('[data-testid="stAlert"]', form);
      const message = label(result);
      if (/^Injected device_physical on z2-wl1$/.test(message)) status("T6 injected.");
      if (/ATTACK_CONFLICT|already has an active attack/.test(message)) {
        // T6 is already live from an earlier run: the story continues unchanged.
        status("T6 already running.");
      } else if (/^(Injection failed|Failed to communicate)/.test(message)) {
        status("Injection failed. Check the console before retrying.");
      }
    }
  }

  function show(index, forward = true) {
    state.index = index;
    state.entered = performance.now();
    state.deadline = state.entered + 12000;
    const step = steps[index];
    state.injecting = Boolean(forward && step.enter && !state.attempted);
    if (state.injecting) state.attempted = true;
    state.scrolled = null;
    status(state.injecting ? "Preparing T6…" : "");
    $(".start").hidden = true;
    $(".controls").hidden = false;
    $(".caption").hidden = false;
    $(".caption").textContent = step.caption;
    $(".count").textContent = `${index + 1} / ${steps.length}`;
    $(".back").disabled = index === 0;
    next.disabled = state.injecting;
    next.textContent = index === steps.length - 1 ? "Finish" : "Next";
    (state.injecting ? $(".close") : next).focus({ preventScroll: true });
    panel.classList.remove("talk");
    requestAnimationFrame(() => requestAnimationFrame(() => panel.classList.add("talk")));
    refresh();
  }

  function close() {
    state.closed = true;
    clearInterval(state.timer);
    document.removeEventListener("keydown", onKey, true);
    mount.remove();
  }

  function advance() {
    if (state.injecting) return;
    if (state.index === steps.length - 1) close();
    else show(state.index + 1);
  }

  function back() {
    if (state.index > 0) show(state.index - 1, false);
  }

  function onKey(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
      return;
    }
    if (state.index < 0) return;
    const forward = ["ArrowRight", " ", "PageDown"].includes(event.key);
    const backward = ["ArrowLeft", "PageUp"].includes(event.key);
    if (!forward && !backward) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) return;
    if (forward) advance();
    else back();
  }

  $(".start").addEventListener("click", () => {
    show(0);
    state.timer = setInterval(refresh, 500);
  });
  next.addEventListener("click", advance);
  $(".back").addEventListener("click", back);
  $(".close").addEventListener("click", close);
  document.addEventListener("keydown", onKey, true);
})();
