(() => {
  const WELCOME_MSG =
    "Hi there! 👋 Welcome to RubixRank.\n\nI'm your AI business assistant. I can help you explore our services, grow your online presence, discuss your project or connect you with our team.\n\nHow can I help you today?";

  const QUICK_ACTIONS = [
    { label: 'Explore Our Services', prompt: 'What services does RubixRank offer?' },
    { label: 'Get a Free Consultation', action: 'lead', service: 'SEO' },
    { label: 'SEO Services', prompt: 'Tell me about RubixRank SEO services and how you work.' },
    { label: 'Website Development', prompt: 'Can you help with website development, WordPress, or eCommerce?' },
    { label: 'Digital Marketing', prompt: 'How does RubixRank approach digital marketing, Google Ads, and Meta Ads?' },
    { label: 'Get a Quote', action: 'lead', service: 'Digital Marketing' },
    { label: 'White-Label Partnership', prompt: 'How does your white-label partnership for agencies work?' },
    { label: 'Talk to Our Team', action: 'lead', service: 'General Enquiry' },
  ];

  const STORAGE_KEY = 'rr_chat_history_v1';
  const NUDGE_KEY = 'rr_chat_nudge_dismissed';

  const state = {
    open: false,
    loading: false,
    messages: [],
    lastUserMessage: null,
  };

  function loadHistory() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '[]');
      if (Array.isArray(saved) && saved.length > 0) {
        state.messages = saved.slice(-30);
        return;
      }
    } catch (_e) {}
    state.messages = [{ role: 'assistant', content: WELCOME_MSG, ts: nowTime() }];
  }

  function saveHistory() {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state.messages.slice(-30)));
    } catch (_e) {}
  }

  function nowTime() {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  // Safe Markdown renderer (escapes HTML first, prevents XSS)
  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderSafeMarkdown(text) {
    let html = escapeHtml(text);

    // Safe links [label](url) - allow only relative /... or https://...
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label, url) => {
      const cleanUrl = url.trim();
      if (/^(\/[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=-]*|https:\/\/[^\s]+)$/.test(cleanUrl)) {
        const isExt = cleanUrl.startsWith('https://');
        return `<a href="${cleanUrl}"${isExt ? ' target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`;
      }
      return label;
    });

    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    // Bold & Italic
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');

    // Paragraphs and simple bullet lists
    const lines = html.split('\n');
    const out = [];
    let inList = false;

    for (const line of lines) {
      const trimmed = line.trim();
      if (/^[-•*]\s+/.test(trimmed)) {
        if (!inList) {
          out.push('<ul>');
          inList = true;
        }
        out.push(`<li>${trimmed.replace(/^[-•*]\s+/, '')}</li>`);
      } else {
        if (inList) {
          out.push('</ul>');
          inList = false;
        }
        if (trimmed) {
          out.push(`<p>${trimmed}</p>`);
        }
      }
    }
    if (inList) out.push('</ul>');
    return out.join('') || '<p></p>';
  }

  // Build DOM
  const root = document.createElement('div');
  root.className = 'rr-chat-root';
  root.innerHTML = `
    <div class="rr-launcher-wrap" id="rr-launcher-wrap">
      <div class="rr-nudge" id="rr-nudge" hidden>
        <button class="rr-nudge-close" id="rr-nudge-close" aria-label="Dismiss welcome message">×</button>
        Need help with SEO, marketing, or a website? Ask RubixRank AI!
      </div>
      <button class="rr-launcher" id="rr-launcher" aria-label="Chat with Us - Open RubixRank AI Assistant" aria-expanded="false">
        <span class="rr-launcher-icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        </span>
        <span>Chat with Us</span>
      </button>
    </div>

    <section class="rr-window" id="rr-window" role="dialog" aria-label="RubixRank AI Assistant" hidden>
      <header class="rr-header">
        <div class="rr-header-brand">
          <img src="/assets/img/logo.png" alt="RubixRank logo" width="36" height="36">
          <div>
            <div class="rr-header-title">RubixRank AI Assistant</div>
            <div class="rr-header-sub"><span class="rr-status-dot"></span> AI Assistant • Available 24/7</div>
          </div>
        </div>
        <div class="rr-header-actions">
          <button class="rr-icon-btn" id="rr-new-chat" title="New conversation" aria-label="Start new conversation">↺</button>
          <button class="rr-icon-btn" id="rr-minimize" title="Minimize" aria-label="Minimize chat">—</button>
          <button class="rr-icon-btn" id="rr-close" title="Close" aria-label="Close chat">✕</button>
        </div>
      </header>

      <div class="rr-messages" id="rr-messages" aria-live="polite"></div>

      <div class="rr-quick" id="rr-quick" aria-label="Quick actions"></div>

      <form class="rr-composer" id="rr-composer">
        <textarea class="rr-input" id="rr-input" rows="1" placeholder="Ask about SEO, web dev, ads, or request a quote..." aria-label="Type your message"></textarea>
        <button class="rr-send" id="rr-send" type="submit" aria-label="Send message">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
        </button>
      </form>
    </section>
  `;
  document.body.appendChild(root);

  const launcherWrap = document.getElementById('rr-launcher-wrap');
  const launcher = document.getElementById('rr-launcher');
  const nudge = document.getElementById('rr-nudge');
  const nudgeClose = document.getElementById('rr-nudge-close');
  const win = document.getElementById('rr-window');
  const messagesEl = document.getElementById('rr-messages');
  const quickEl = document.getElementById('rr-quick');
  const composer = document.getElementById('rr-composer');
  const inputEl = document.getElementById('rr-input');
  const sendBtn = document.getElementById('rr-send');
  const newChatBtn = document.getElementById('rr-new-chat');
  const minBtn = document.getElementById('rr-minimize');
  const closeBtn = document.getElementById('rr-close');

  // Render quick actions
  QUICK_ACTIONS.forEach((qa) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rr-chip';
    btn.textContent = qa.label;
    btn.onclick = () => {
      if (qa.action === 'lead') {
        openLeadForm(qa.service);
      } else {
        sendUserMessage(qa.prompt);
      }
    };
    quickEl.appendChild(btn);
  });

  function scrollToBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function renderMessages() {
    messagesEl.innerHTML = '';
    state.messages.forEach((m, idx) => {
      const wrap = document.createElement('div');
      wrap.className = `rr-msg ${m.role}`;

      const bubble = document.createElement('div');
      bubble.className = 'rr-bubble';
      bubble.innerHTML = m.role === 'assistant' ? renderSafeMarkdown(m.content) : `<p>${escapeHtml(m.content)}</p>`;
      wrap.appendChild(bubble);

      const meta = document.createElement('div');
      meta.className = 'rr-msg-meta';
      const ts = document.createElement('span');
      ts.textContent = m.ts || '';
      meta.appendChild(ts);

      if (m.role === 'assistant') {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'rr-msg-action';
        copyBtn.textContent = 'Copy';
        copyBtn.onclick = async () => {
          try {
            await navigator.clipboard.writeText(m.content);
            copyBtn.textContent = 'Copied';
            setTimeout(() => (copyBtn.textContent = 'Copy'), 1500);
          } catch (_e) {}
        };
        meta.appendChild(copyBtn);

        if (m.error && idx === state.messages.length - 1 && state.lastUserMessage) {
          const retryBtn = document.createElement('button');
          retryBtn.type = 'button';
          retryBtn.className = 'rr-msg-action';
          retryBtn.textContent = '↻ Retry';
          retryBtn.onclick = () => {
            state.messages.pop();
            requestAssistantReply();
          };
          meta.appendChild(retryBtn);
        }
      }

      wrap.appendChild(meta);
      messagesEl.appendChild(wrap);
    });
    scrollToBottom();
  }

  function showTyping() {
    const t = document.createElement('div');
    t.className = 'rr-msg assistant';
    t.id = 'rr-typing-indicator';
    t.innerHTML = '<div class="rr-typing" aria-label="RubixRank AI is typing"><span></span><span></span><span></span></div>';
    messagesEl.appendChild(t);
    scrollToBottom();
  }

  function hideTyping() {
    const t = document.getElementById('rr-typing-indicator');
    if (t) t.remove();
  }

  function shouldOfferLeadCard(text) {
    return /\b(quote|quotation|consultation|callback|contact our team|send your enquiry|share your details|connect you with)\b/i.test(text);
  }

  async function requestAssistantReply() {
    if (state.loading) return;
    state.loading = true;
    sendBtn.disabled = true;
    showTyping();

    const apiMessages = state.messages
      .filter((m) => !m.error && (m.role === 'user' || m.role === 'assistant'))
      .slice(-14)
      .map((m) => ({ role: m.role, content: m.content }));

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({ messages: apiMessages, stream: true }),
      });

      const contentType = res.headers.get('content-type') || '';

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Unable to connect to RubixRank AI right now.');
      }

      hideTyping();

      if (contentType.includes('text/event-stream') && res.body) {
        const assistantMsg = { role: 'assistant', content: '', ts: nowTime() };
        state.messages.push(assistantMsg);
        renderMessages();

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const payload = JSON.parse(line.slice(6));
            if (payload.delta) {
              assistantMsg.content += payload.delta;
              const lastBubble = messagesEl.querySelector('.rr-msg.assistant:last-child .rr-bubble');
              if (lastBubble) {
                lastBubble.innerHTML = renderSafeMarkdown(assistantMsg.content);
                scrollToBottom();
              }
            }
            if (payload.error) {
              throw new Error(payload.error);
            }
          }
        }

        if (!assistantMsg.content.trim()) {
          assistantMsg.content = 'How can I help you with RubixRank services today?';
        }
        saveHistory();
        renderMessages();
      } else {
        const data = await res.json();
        const reply = data.reply || 'How can I help you with RubixRank services today?';
        state.messages.push({ role: 'assistant', content: reply, ts: nowTime() });
        saveHistory();
        renderMessages();
      }
    } catch (err) {
      hideTyping();
      state.messages.push({
        role: 'assistant',
        content: `${err.message || 'Connection error.'} You can retry or [reach our team on the Contact page](/contact.html).`,
        ts: nowTime(),
        error: true,
      });
      renderMessages();
    } finally {
      state.loading = false;
      sendBtn.disabled = false;
    }
  }

  function sendUserMessage(text) {
    const clean = String(text || '').trim();
    if (!clean || state.loading) return;
    state.lastUserMessage = clean;
    state.messages.push({ role: 'user', content: clean, ts: nowTime() });
    saveHistory();
    renderMessages();
    if (shouldOfferLeadCard(clean)) {
      // Let AI answer first, user can also click quick action to open lead form
    }
    requestAssistantReply();
  }

  function buildConversationSummary() {
    const userMsgs = state.messages
      .filter((m) => m.role === 'user')
      .slice(-4)
      .map((m) => m.content);
    return userMsgs.length ? `Visitor discussed: ${userMsgs.join(' | ').slice(0, 500)}` : 'Visitor requested a consultation via RubixRank AI Assistant.';
  }

  function openLeadForm(defaultService = 'SEO') {
    const existing = document.getElementById('rr-lead-wrap');
    if (existing) existing.remove();

    const wrap = document.createElement('div');
    wrap.className = 'rr-msg assistant';
    wrap.id = 'rr-lead-wrap';
    wrap.innerHTML = `
      <form class="rr-lead-box" id="rr-lead-form">
        <h4>Send Your Enquiry to RubixRank</h4>
        <input name="name" placeholder="Full Name *" required>
        <input name="email" type="email" placeholder="Email Address *" required>
        <input name="phone" type="tel" placeholder="Phone / WhatsApp with country code (optional)">
        <input name="company" placeholder="Company / Business Name (optional)">
        <input name="website" type="url" placeholder="Website URL (https://..., optional)">
        <select name="service">
          <option>SEO</option>
          <option>Digital Marketing</option>
          <option>Website Development</option>
          <option>App Development</option>
          <option>Google &amp; Meta Ads</option>
          <option>White-Label Partnership</option>
          <option>General Enquiry</option>
        </select>
        <input name="budget" placeholder="Estimated Budget (optional)">
        <select name="preferredContact">
          <option value="Email">Preferred Contact: Email</option>
          <option value="Phone / WhatsApp">Preferred Contact: Phone / WhatsApp</option>
          <option value="Telegram">Preferred Contact: Telegram</option>
        </select>
        <textarea name="requirements" rows="2" placeholder="Project requirements &amp; goals *" required></textarea>
        <div class="rr-lead-actions">
          <button type="submit" class="rr-btn-sm">Review Summary</button>
          <button type="button" class="rr-btn-sm ghost" id="rr-lead-cancel">Cancel</button>
        </div>
      </form>
    `;
    messagesEl.appendChild(wrap);
    const form = wrap.querySelector('#rr-lead-form');
    if (form.service && defaultService) {
      for (const opt of form.service.options) {
        if (opt.value.toLowerCase().includes(defaultService.toLowerCase())) {
          form.service.value = opt.value;
          break;
        }
      }
    }
    wrap.querySelector('#rr-lead-cancel').onclick = () => wrap.remove();

    form.onsubmit = (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      if (!data.name.trim() || !data.email.trim() || !data.requirements.trim()) return;

      // Show confirmation summary & ask explicit permission
      wrap.innerHTML = `
        <div class="rr-lead-box">
          <h4>Confirm &amp; Send via Telegram</h4>
          <div><strong>Name:</strong> ${escapeHtml(data.name)}</div>
          <div><strong>Email:</strong> ${escapeHtml(data.email)}</div>
          ${data.phone ? `<div><strong>Phone:</strong> ${escapeHtml(data.phone)}</div>` : ''}
          ${data.company ? `<div><strong>Business:</strong> ${escapeHtml(data.company)}</div>` : ''}
          ${data.website ? `<div><strong>Website:</strong> ${escapeHtml(data.website)}</div>` : ''}
          <div><strong>Service:</strong> ${escapeHtml(data.service)}</div>
          ${data.budget ? `<div><strong>Budget:</strong> ${escapeHtml(data.budget)}</div>` : ''}
          <div><strong>Preferred Contact:</strong> ${escapeHtml(data.preferredContact)}</div>
          <div><strong>Requirements:</strong> ${escapeHtml(data.requirements)}</div>
          <label style="display:flex;gap:.45rem;align-items:flex-start;font-weight:500;font-size:.8rem;margin-top:.2rem">
            <input type="checkbox" id="rr-consent" style="width:auto;margin-top:.15rem" required>
            <span>I consent to sending my enquiry details to the RubixRank team via Telegram.</span>
          </label>
          <div id="rr-lead-err" style="color:#C0262D;font-size:.8rem;display:none"></div>
          <div class="rr-lead-actions">
            <button type="button" class="rr-btn-sm" id="rr-confirm-send">Confirm &amp; Send</button>
            <button type="button" class="rr-btn-sm ghost" id="rr-confirm-back">Cancel</button>
          </div>
        </div>
      `;

      wrap.querySelector('#rr-confirm-back').onclick = () => wrap.remove();
      const confirmBtn = wrap.querySelector('#rr-confirm-send');
      const errBox = wrap.querySelector('#rr-lead-err');
      const consentChk = wrap.querySelector('#rr-consent');

      confirmBtn.onclick = async () => {
        if (!consentChk.checked) {
          errBox.style.display = 'block';
          errBox.textContent = 'Please check the consent box to send your enquiry.';
          return;
        }
        confirmBtn.disabled = true;
        confirmBtn.textContent = 'Sending...';
        errBox.style.display = 'none';

        try {
          const res = await fetch('/api/lead', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({
              ...data,
              summary: buildConversationSummary(),
              consent: true,
              submissionId: 'lead_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8),
            }),
          });
          const result = await res.json().catch(() => ({}));
          if (!res.ok || !result.ok) {
            throw new Error(result.error || 'Could not deliver your enquiry. Please try again.');
          }

          wrap.remove();
          state.messages.push({
            role: 'assistant',
            content: `✅ Thank you, **${data.name}**! Your enquiry (Ref: \`${result.leadId}\`) has been delivered to the RubixRank team. We'll reach out via **${data.preferredContact}** soon.`,
            ts: nowTime(),
          });
          saveHistory();
          renderMessages();
        } catch (err) {
          confirmBtn.disabled = false;
          confirmBtn.textContent = 'Confirm & Send';
          errBox.style.display = 'block';
          errBox.textContent = err.message || 'Delivery failed. Please retry or use the Contact Us page.';
        }
      };
      scrollToBottom();
    };
    scrollToBottom();
  }

  function setOpen(nextOpen) {
    state.open = nextOpen;
    if (nextOpen) {
      win.hidden = false;
      win.classList.remove('rr-closing');
      launcherWrap.hidden = true;
      launcher.setAttribute('aria-expanded', 'true');
      if (nudge) nudge.hidden = true;
      scrollToBottom();
      setTimeout(() => inputEl.focus(), 60);
    } else {
      win.classList.add('rr-closing');
      launcher.setAttribute('aria-expanded', 'false');
      setTimeout(() => {
        if (!state.open) {
          win.hidden = true;
          win.classList.remove('rr-closing');
          launcherWrap.hidden = false;
        }
      }, 200);
    }
  }

  launcher.onclick = () => setOpen(true);
  minBtn.onclick = () => setOpen(false);
  closeBtn.onclick = () => setOpen(false);
  newChatBtn.onclick = () => {
    state.messages = [{ role: 'assistant', content: WELCOME_MSG, ts: nowTime() }];
    state.lastUserMessage = null;
    saveHistory();
    renderMessages();
  };

  if (nudge && nudgeClose) {
    try {
      if (!sessionStorage.getItem(NUDGE_KEY)) {
        setTimeout(() => {
          if (!state.open) nudge.hidden = false;
        }, 4000);
      }
    } catch (_e) {}
    nudgeClose.onclick = () => {
      nudge.hidden = true;
      try {
        sessionStorage.setItem(NUDGE_KEY, '1');
      } catch (_e) {}
    };
  }

  inputEl.addEventListener('input', () => {
    inputEl.style.height = 'auto';
    inputEl.style.height = Math.min(110, inputEl.scrollHeight) + 'px';
  });

  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      composer.requestSubmit();
    }
  });

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.open) {
      setOpen(false);
      launcher.focus();
    }
  });

  composer.onsubmit = (e) => {
    e.preventDefault();
    const val = inputEl.value.trim();
    if (!val || state.loading) return;
    inputEl.value = '';
    inputEl.style.height = 'auto';
    sendUserMessage(val);
  };

  loadHistory();
  renderMessages();
})();
