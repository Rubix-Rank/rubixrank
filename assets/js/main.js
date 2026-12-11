(() => {
  const $ = (s) => document.querySelector(s);
  document.documentElement.classList.add("js");

  const T = (m, s) => {
    const t = $("#toast");
    if (!t) return;
    t.textContent = m;
    t.className = "s";
    clearTimeout(t._tid);
    t._tid = setTimeout(() => {
      t.className = "";
    }, s || 4000);
  };

  function heroAnim() {
    const r = $("#rows");
    if (!r || r.dataset.d) return;
    r.dataset.d = "1";
    const k = JSON.parse(r.dataset.k || "[]");
    r.innerHTML = k.map((x) => `<div class="row"><span>${x[0]}</span><b>#14</b></div>`).join("");
    const rd = matchMedia("(prefers-reduced-motion:reduce)").matches;
    [...r.children].forEach((row, i) => {
      const b = row.querySelector("b");
      let p = 14;
      const e = k[i][1];
      const go = () => {
        rd ? (p = e) : p--;
        b.textContent = "#" + p;
        if (p > e) setTimeout(go, 90);
        else if (e == 1) row.classList.add("top");
      };
      setTimeout(go, 500 + i * 350);
    });
  }

  function reveal() {
    const els = document.querySelectorAll(".rv:not(.in)");
    if (!("IntersectionObserver" in window)) {
      els.forEach((e) => e.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((x) => {
          if (x.isIntersecting) {
            x.target.classList.add("in");
            io.unobserve(x.target);
          }
        }),
      { rootMargin: "0px 0px -8% 0px" }
    );
    els.forEach((e) => io.observe(e));
    setTimeout(() => els.forEach((e) => e.classList.add("in")), 2500);
  }

  function spot() {
    document.querySelectorAll(".card").forEach((c) => {
      c.onpointermove = (e) => {
        const r = c.getBoundingClientRect();
        c.style.setProperty("--x", e.clientX - r.left + "px");
        c.style.setProperty("--y", e.clientY - r.top + "px");
      };
    });
  }

  function genSubmissionId() {
    if (crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    return "sub_" + Date.now() + "_" + Math.random().toString(36).slice(2, 10);
  }

  function initContactForm() {
    const f = $("#f");
    if (!f) return;

    const searchParams = new URLSearchParams(location.search || (location.hash.split("?")[1] || ""));
    const preService = searchParams.get("service");
    if (preService && f.service) {
      for (const opt of f.service.options) {
        if (opt.value.toLowerCase() === preService.toLowerCase() || opt.text.toLowerCase() === preService.toLowerCase()) {
          f.service.value = opt.value;
          break;
        }
      }
    }

    let submissionId = genSubmissionId();
    let isSubmitting = false;

    const statusEl = $("#form-status");
    const submitBtn = f.querySelector('button[type="submit"]');

    f.onsubmit = async (e) => {
      e.preventDefault();
      if (isSubmitting) return;

      let ok = true;
      const setErr = (n, m) => {
        if (!f[n]) return;
        const errSpan = f[n].parentElement.querySelector(".err");
        if (errSpan) errSpan.textContent = m || "";
        if (m) ok = false;
      };

      setErr("name", f.name.value.trim().length >= 2 ? "" : "Please enter your full name.");
      setErr("email", /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.value.trim()) ? "" : "Please enter a valid email address.");

      const urlVal = f.url ? f.url.value.trim() : "";
      if (urlVal && !/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(urlVal)) {
        setErr("url", "Please enter a valid URL starting with http:// or https://");
      } else if (f.url) {
        setErr("url", "");
      }

      setErr("msg", f.msg.value.trim().length >= 10 ? "" : "Please add a few details about your goals (at least 10 characters).");

      // Honeypot check
      if (f.website && f.website.value) {
        return;
      }
      if (!ok) return;

      isSubmitting = true;
      const origText = submitBtn ? submitBtn.textContent : "Start a conversation";
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Sending enquiry...";
      }
      if (statusEl) {
        statusEl.className = "form-status";
        statusEl.textContent = "";
      }

      const payload = {
        name: f.name.value.trim(),
        email: f.email.value.trim(),
        phone: f.phone ? f.phone.value.trim() : "",
        company: f.company ? f.company.value.trim() : "",
        url: urlVal,
        service: f.service ? f.service.value : "",
        budget: f.budget ? f.budget.value : "",
        msg: f.msg.value.trim(),
        website: f.website ? f.website.value : "",
        pageUrl: location.href,
        submissionId,
      };

      try {
        const res = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));

        if (res.ok && data.ok) {
          f.reset();
          submissionId = genSubmissionId();
          const msg = `Thank you! Your enquiry (Ref: ${data.leadId || "Confirmed"}) has been delivered to the RubixRank team.`;
          T(msg, 6000);
          if (statusEl) {
            statusEl.className = "form-status ok";
            statusEl.textContent = msg;
          }
        } else {
          const errMsg = data.error || "Could not deliver your enquiry right now. Your details are still here—please try again or connect via LinkedIn / RubixRank AI Assistant.";
          T(errMsg, 6000);
          if (statusEl) {
            statusEl.className = "form-status err-box";
            statusEl.textContent = errMsg;
          }
        }
      } catch (_err) {
        const netMsg = "Network error while sending your enquiry. Your form details are preserved—please check your connection and retry.";
        T(netMsg, 6000);
        if (statusEl) {
          statusEl.className = "form-status err-box";
          statusEl.textContent = netMsg;
        }
      } finally {
        isSubmitting = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = origText;
        }
      }
    };
  }

  async function initTelegramCard() {
    const card = $("#tg-card");
    const btn = $("#tg-open-btn");
    const fallback = $("#tg-fallback");
    if (!card) return;

    try {
      const res = await fetch("/api/config", { headers: { Accept: "application/json" } });
      if (!res.ok) throw new Error("Config unavailable");
      const cfg = await res.json();
      const username = (cfg.telegramBotUsername || "").replace(/^@/, "").trim();
      if (username && /^[A-Za-z0-9_]{3,64}$/.test(username)) {
        if (btn) {
          btn.href = `https://t.me/${encodeURIComponent(username)}`;
          btn.hidden = false;
        }
        if (fallback) fallback.hidden = true;
      } else {
        if (btn) btn.hidden = true;
        if (fallback) fallback.hidden = false;
      }
    } catch (_e) {
      if (btn) btn.hidden = true;
      if (fallback) fallback.hidden = false;
    }
  }

  // Mobile menu
  const mb = $("#mb");
  const nv = $("#nv");
  const hd = $("#hd");
  if (mb && nv && hd) {
    mb.onclick = () => {
      const ul = nv.querySelector("ul");
      if (ul) ul.style.top = hd.getBoundingClientRect().bottom + "px";
      const o = nv.classList.toggle("open");
      document.documentElement.classList.toggle("menu-open", o);
      mb.setAttribute("aria-expanded", String(o));
      mb.textContent = o ? "✕" : "☰";
    };
    addEventListener("keydown", (e) => {
      if (e.key === "Escape" && nv.classList.contains("open")) mb.click();
    });
    nv.addEventListener("click", (e) => {
      if (e.target.closest("a") && nv.classList.contains("open")) setTimeout(() => mb.click(), 0);
    });
  }

  // Scroll progress bar + sticky header
  let ly = 0;
  addEventListener(
    "scroll",
    () => {
      const y = scrollY;
      const d = document.documentElement;
      const bar = $("#bar");
      if (bar) bar.style.width = (y / (d.scrollHeight - innerHeight || 1)) * 100 + "%";
      if (hd && nv) hd.classList.toggle("hide", y > ly && y > 200 && !nv.classList.contains("open"));
      ly = y;
    },
    { passive: true }
  );

  // Theme toggle with ink view transition
  function ink(x, y, apply) {
    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion:reduce)").matches) return apply();
    const W = innerWidth,
      Hh = innerHeight,
      cw = 520,
      ch = Math.max(200, Math.round((cw * Hh) / W)),
      cv = document.createElement("canvas");
    cv.width = cw;
    cv.height = ch;
    const g = cv.getContext("2d"),
      cx = (x / W) * cw,
      cy = (y / Hh) * ch;
    const far = Math.max(Math.hypot(cx, cy), Math.hypot(cw - cx, cy), Math.hypot(cx, ch - cy), Math.hypot(cw - cx, ch - cy));
    const ph = [0, 1, 2].map(() => Math.random() * 6.28),
      sp = [...Array(18)].map(() => [Math.random() * 6.28, 0.12 + Math.random() * 0.3, 0.04 + Math.random() * 0.07]);
    const st = document.createElement("style");
    document.head.appendChild(st);
    const base = "::view-transition-old(root),::view-transition-new(root){animation:none;mix-blend-mode:normal}";
    const draw = (t) => {
      const e = 1 - Math.pow(1 - t, 3),
        R = far * 1.45 * e,
        L = Math.sin(Math.PI * Math.min(1, t * 1.25));
      g.clearRect(0, 0, cw, ch);
      g.fillStyle = "#000";
      g.beginPath();
      for (let i = 0; i <= 200; i++) {
        const a = (i / 200) * 6.2832;
        let n = 0.1 * Math.sin(5 * a + ph[0] + 4 * t) + 0.07 * Math.sin(9 * a + ph[1] - 3 * t) + 0.04 * Math.sin(17 * a + ph[2]);
        sp.forEach((s) => {
          const d = Math.atan2(Math.sin(a - s[0]), Math.cos(a - s[0]));
          n += s[1] * Math.exp((-d * d) / (s[2] * s[2] * 2)) * L;
        });
        const r = R * (1 + n);
        const px = cx + Math.cos(a) * r,
          py = cy + Math.sin(a) * r;
        i ? g.lineTo(px, py) : g.moveTo(px, py);
      }
      g.closePath();
      g.fill();
      const u = cv.toDataURL();
      st.textContent =
        base +
        `::view-transition-new(root){-webkit-mask-image:url(${u});mask-image:url(${u});-webkit-mask-size:100% 100%;mask-size:100% 100%}`;
    };
    draw(0.001);
    const vt = document.startViewTransition(apply);
    vt.ready.then(() => {
      const t0 = performance.now(),
        D = 1400,
        f = (n) => {
          const t = Math.min(1, (n - t0) / D);
          draw(t);
          if (t < 1) requestAnimationFrame(f);
        };
      requestAnimationFrame(f);
    });
    vt.finished.finally(() => st.remove());
  }

  const r = document.documentElement,
    tg = $("#tg");
  if (tg) {
    const set = (v) => {
      r.dataset.t = v;
      tg.setAttribute("aria-pressed", String(v === "dark"));
    };
    let v = "light";
    try {
      v = localStorage.getItem("rr-t") || (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light");
    } catch (_e) {}
    set(v);
    tg.onclick = () => {
      const b = tg.getBoundingClientRect();
      v = v === "dark" ? "light" : "dark";
      ink(b.left + b.width / 2, b.top + b.height / 2, () => set(v));
      try {
        localStorage.setItem("rr-t", v);
      } catch (_e) {}
    };
  }

  function initTabs() {
    document.querySelectorAll("[data-tabs]").forEach((wrap) => {
      const btns = wrap.querySelectorAll(".tab-btn");
      const panels = wrap.querySelectorAll(".tab-panel");
      btns.forEach((btn, idx) => {
        btn.addEventListener("click", () => {
          btns.forEach((b) => b.classList.remove("active"));
          panels.forEach((p) => p.classList.remove("active"));
          btn.classList.add("active");
          if (panels[idx]) panels[idx].classList.add("active");
        });
      });
    });
  }

  heroAnim();
  initContactForm();
  initTelegramCard();
  initTabs();
  reveal();
  spot();
})();
