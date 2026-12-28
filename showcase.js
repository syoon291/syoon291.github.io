// Previews run on disposable, fictional examples. Only the requested local speech clips load on demand.
(() => {
  const gallery = document.querySelector(".gallery");
  const views = document.querySelector(".views");
  const preview = document.querySelector(".preview");
  const sample = preview.querySelector(".sample");

  function setLayout(layout) {
    gallery.dataset.layout = layout;
    for (const button of views.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.view === layout));
    }
  }

  try {
    if (localStorage.getItem("portfolio.layout") === "list") setLayout("list");
  } catch {}
  views.hidden = false;
  views.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    setLayout(button.dataset.view);
    try { localStorage.setItem("portfolio.layout", button.dataset.view); } catch {}
  });

  const phrases = [
    ["ありがとう", "Arigatō", "Thank you", "audio/b1-10.mp3"],
    ["すみません", "Sumimasen", "Excuse me / Sorry", "audio/b1-09.mp3"],
    ["わからない", "Wakaranai", "I don’t understand", "audio/b1-01.mp3"]
  ];
  const ideas = [
    ["Idea", "Make the first step small enough to repeat.", "See source"],
    ["Sample video · Small habits", "“I started by putting my running shoes next to the door.”", "Show prompt"],
    ["Writing prompt", "What could you leave by the door tonight?", "Back to idea"]
  ];

  // Bind events on the fresh template nodes so closing and reopening resets each example.
  function initSample(id) {
    const find = selector => sample.querySelector(selector);
    const button = find(".try");
    switch (id) {
      case "side-trips": {
        const stops = [
          ["09:30", "Odori Park", "テレビ塔はどちらですか？", "Which way to the TV tower?"],
          ["10:15", "Sapporo TV Tower", "今日は遠くまで見えますか？", "Is the view clear today?"],
          ["11:20", "Soup Curry GARAKU", "今、何分待ちですか？", "How long is the wait?"],
          ["13:10", "Tanukikoji Arcade", "味噌ラーメンのお店は近くにありますか？", "Is there a miso ramen shop nearby?"]
        ];
        let index = 0;
        const showStop = () => {
          const [time, name, japanese, english] = stops[index];
          find("[data-stage]").textContent = time + " · Stop " + (index + 1) + " of " + stops.length;
          find("[data-stop]").textContent = name;
          find("[data-japanese]").textContent = japanese;
          find("[data-english]").textContent = english;
          button.textContent = index === stops.length - 1 ? "Back to the park" : "Next stop";
        };
        button.addEventListener("click", () => {
          index = (index + 1) % stops.length;
          showStop();
        });
        showStop();
        break;
      }
      case "nihongo": {
        let index = 0;
        const answer = find("[data-answer]");
        const listen = find(".listen");
        const status = find(".audio-error");
        const clip = new Audio();
        const stop = () => {
          clip.pause();
          listen.querySelector("span").textContent = "Listen";
        };
        preview.addEventListener("close", stop, { once: true });
        clip.onended = stop;
        listen.onclick = () => {
          if (!clip.paused) return stop();
          status.hidden = true;
          clip.src = phrases[index][3];
          listen.querySelector("span").textContent = "Stop";
          clip.play().catch(error => {
            if (error.name === "AbortError") return;
            stop();
            status.hidden = false;
          });
        };
        button.onclick = () => {
          if (!answer.hidden) {
            stop();
            status.hidden = true;
            index = (index + 1) % phrases.length;
            const [word, reading, meaning] = phrases[index];
            find("[data-word]").textContent = word;
            find("[data-reading]").textContent = reading;
            answer.textContent = meaning;
          }
          answer.hidden = !answer.hidden;
          button.textContent = answer.hidden ? "Reveal meaning" : "Next phrase";
        };
        break;
      }
      case "genki": {
        let added = false;
        button.onclick = () => {
          added = !added;
          find("[data-energy]").textContent = added ? "1,760 kcal" : "1,640 kcal";
          find("progress").value = added ? 1760 : 1640;
          find("[data-protein]").textContent = added ? "112 g protein" : "102 g protein";
          button.textContent = added ? "Remove yogurt" : "Add yogurt · 120 kcal";
        };
        break;
      }
      case "tane": {
        let index = 0;
        button.onclick = () => {
          index = (index + 1) % ideas.length;
          const [kind, text, action] = ideas[index];
          find("[data-kind]").textContent = kind;
          find("[data-text]").textContent = text;
          button.textContent = action;
        };
        break;
      }
      case "shiori": {
        let queued = false;
        button.onclick = () => {
          queued = !queued;
          find("[data-bucket]").textContent = queued ? "Queued for agent" : "Inbox";
          button.textContent = queued ? "Return to inbox" : "Queue task";
        };
        break;
      }
      case "freedom": {
        const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
        const spending = find("input");
        spending.oninput = () => {
          const monthly = money.format(spending.valueAsNumber);
          spending.setAttribute("aria-valuetext", monthly);
          find("[data-month]").textContent = monthly;
          find("[data-target]").textContent = money.format(spending.valueAsNumber * 12 * 25);
        };
        break;
      }
      case "liftlog": {
        const days = find("select");
        const update = () => {
          const plan = window.Lift.generatePlan({ days: Number(days.value) });
          find("[data-split]").textContent = plan.schedule.map(day => day.name).join(" · ");
        };
        days.onchange = update;
        update();
        break;
      }
    }
  }

  if (typeof preview.showModal !== "function") return;
  for (const app of gallery.querySelectorAll("article")) {
    if (app.id === "liftlog" && !window.Lift) continue;
    const notes = app.querySelector(".notes");
    const button = document.createElement("button");
    const name = app.querySelector("h3").textContent;
    button.type = "button";
    button.className = "peek";
    button.textContent = "Preview";
    button.setAttribute("aria-label", "Preview " + name);
    button.setAttribute("aria-haspopup", "dialog");
    button.addEventListener("click", () => {
      preview.querySelector("h2").textContent = name;
      preview.querySelector(".preview-links").replaceChildren(
        app.querySelector(".launch").cloneNode(true), notes.cloneNode(true)
      );
      sample.replaceChildren(app.querySelector("template").content.cloneNode(true));
      initSample(app.id);
      button.focus({ preventScroll: true });
      preview.showModal();
      preview.scrollTop = 0;
    });
    notes.replaceWith(button);
  }
  preview.querySelector("[data-close]").addEventListener("click", () => preview.close());
  preview.addEventListener("click", event => {
    if (event.target !== preview) return;
    const box = preview.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) preview.close();
  });
})();
