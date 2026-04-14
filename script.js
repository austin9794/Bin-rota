const ROTA = ["Anish","Fakhir","Muhammad","Abdul Rahman","Nathan","Umair"];
const APP_URL = window.location.href.split('?')[0];

function initials(name) {
  const p = name.trim().split(' ');
  return p.length > 1 ? p[0][0] + p[p.length-1][0] : p[0].slice(0,2);
}

function loadState() {
  const s = localStorage.getItem('bin_state');
  return s ? JSON.parse(s) : { currentIdx: 0, since: Date.now(), emailSent: false };
}

function saveState(s) {
  localStorage.setItem('bin_state', JSON.stringify(s));
}

function loadHistory() {
  const h = localStorage.getItem('bin_history');
  return h ? JSON.parse(h) : [];
}

function saveHistory(h) {
  localStorage.setItem('bin_history', JSON.stringify(h));
}

function loadSettings() {
  const s = localStorage.getItem('bin_settings');
  return s ? JSON.parse(s) : { emails: {}, ejsService: '', ejsTemplate: '', ejsKey: '' };
}

function saveSettings() {
  const settings = loadSettings();
  settings.ejsService = document.getElementById('ejs-service').value.trim();
  settings.ejsTemplate = document.getElementById('ejs-template').value.trim();
  settings.ejsKey = document.getElementById('ejs-key').value.trim();
  ROTA.forEach(name => {
    const el = document.getElementById('email_' + name.replace(/\s/g,'_'));
    if (el) settings.emails[name] = el.value.trim();
  });
  localStorage.setItem('bin_settings', JSON.stringify(settings));
  document.getElementById('save-success').style.display = 'inline';
  setTimeout(() => document.getElementById('save-success').style.display = 'none', 2000);
  render();
}

function toggleConfig() {
  const body = document.getElementById('config-body');
  const chev = document.getElementById('chevron');
  body.classList.toggle('open');
  chev.classList.toggle('open');
}

function formatDate(ts) {
  return new Date(ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function daysSince(ts) {
  return Math.floor((Date.now() - ts) / (1000*60*60*24));
}

function markDone() {
  const state = loadState();
  const history = loadHistory();
  const name = ROTA[state.currentIdx];
  history.unshift({ name, ts: Date.now() });
  if (history.length > 20) history.pop();
  saveHistory(history);
  state.currentIdx = (state.currentIdx + 1) % ROTA.length;
  state.since = Date.now();
  state.emailSent = false;
  saveState(state);
  scheduleEmailReminder(state);
  render();
}

function clearHistory() {
  if (confirm('Clear history?')) { saveHistory([]); render(); }
}

function scheduleEmailReminder(state) {
  const settings = loadSettings();
  if (!settings.ejsService || !settings.ejsTemplate || !settings.ejsKey) return;
  const name = ROTA[state.currentIdx];
  const email = settings.emails[name];
  if (!email) return;
  const delay = 3 * 24 * 60 * 60 * 1000;
  const stateSnap = JSON.stringify(state);
  setTimeout(() => {
    const cur = loadState();
    if (JSON.stringify(cur) !== stateSnap) return;
    if (cur.emailSent) return;
    sendEmail(name, email, state.since);
    cur.emailSent = true;
    saveState(cur);
    render();
  }, delay);
}

async function sendEmail(name, email, since) {
  const settings = loadSettings();
  const confirmLink = APP_URL + '?confirm=' + encodeURIComponent(name) + '&since=' + since;
  if (typeof emailjs === 'undefined') {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/@emailjs/browser@4/dist/email.min.js';
    document.head.appendChild(s);
    await new Promise(r => s.onload = r);
    emailjs.init(settings.ejsKey);
  }
  emailjs.send(settings.ejsService, settings.ejsTemplate, {
    to_name: name,
    to_email: email,
    confirm_link: confirmLink,
    message: `Hey ${name}, just a reminder — it's your turn to take the bin out! Tap the link below once you've done it.`
  });
}

function render() {
  const state = loadState();
  const settings = loadSettings();
  const name = ROTA[state.currentIdx];
  const days = daysSince(state.since);
  const isOverdue = days >= 7;

  document.getElementById('current-avatar').textContent = initials(name);
  document.getElementById('current-name').textContent = name;
  document.getElementById('current-since').textContent = 'Since ' + formatDate(state.since) + (days > 0 ? ' · ' + days + ' day' + (days === 1 ? '' : 's') + ' ago' : ' · today');
  document.getElementById('overdue-badge').style.display = isOverdue ? 'inline-block' : 'none';

  const emailConfigured = settings.ejsService && settings.emails[name];
  const dot = document.getElementById('email-dot');
  const label = document.getElementById('email-label');
  if (emailConfigured) {
    dot.className = 'dot ' + (state.emailSent ? 'sent' : 'pending');
    label.textContent = state.emailSent ? 'Reminder sent' : 'Reminder in 3 days';
  } else {
    dot.className = 'dot';
    label.textContent = 'Email reminders not set up';
  }

  const rotaEl = document.getElementById('rota-list');
  rotaEl.innerHTML = ROTA.map((n, i) => {
    const active = i === state.currentIdx;
    return `<div class="rota-row ${active ? 'active' : ''}">
      <span class="rota-num">${i+1}</span>
      <div class="rota-avatar-sm">${initials(n)}</div>
      <span class="rota-name">${n}</span>
      ${active ? '<div class="active-pip"></div>' : ''}
    </div>`;
  }).join('');

  const hist = loadHistory();
  const histEl = document.getElementById('history-list');
  histEl.innerHTML = hist.length === 0
    ? '<div class="empty-history">No history yet</div>'
    : hist.map(h => `<div class="history-row">
        <div class="history-check">✓</div>
        <span class="history-name">${h.name}</span>
        <span class="history-date">${formatDate(h.ts)}</span>
      </div>`).join('');

  document.getElementById('ejs-service').value = settings.ejsService || '';
  document.getElementById('ejs-template').value = settings.ejsTemplate || '';
  document.getElementById('ejs-key').value = settings.ejsKey || '';

  const emailFields = document.getElementById('email-fields');
  emailFields.innerHTML = ROTA.map(n => `
    <div class="config-row">
      <label>${n}</label>
      <input type="email" id="email_${n.replace(/\s/g,'_')}" placeholder="${n.toLowerCase().split(' ')[0]}@example.com" value="${settings.emails[n] || ''}">
    </div>`).join('');
}

function checkConfirmPage() {
  const params = new URLSearchParams(window.location.search);
  const confirmName = params.get('confirm');
  const since = params.get('since');
  if (!confirmName) return;

  document.getElementById('main-app').style.display = 'none';
  document.getElementById('confirm-page').style.display = 'block';
  document.getElementById('confirm-heading').textContent = 'Well done, ' + confirmName + '!';
  document.getElementById('confirm-body').textContent = 'Please confirm you\'ve taken out the bin so the rota can move on to the next person.';

  window._confirmName = confirmName;
  window._confirmSince = since;
}

function confirmDone() {
  const state = loadState();
  const name = ROTA[state.currentIdx];
  if (name === window._confirmName) {
    markDone();
    document.getElementById('confirm-page').innerHTML = `
      <div class="confirm-icon">✓</div>
      <h2 style="font-family:'DM Serif Display',serif;font-size:1.5rem;font-weight:400;margin-bottom:0.5rem;">All done!</h2>
      <p style="font-size:0.88rem;color:var(--muted);line-height:1.6;">Thanks ${window._confirmName}. The rota has been updated.</p>
      <button class="confirm-btn" onclick="window.location.href=APP_URL" style="margin-top:1rem;">Back to rota</button>
    `;
  } else {
    document.getElementById('confirm-page').innerHTML = `
      <div class="confirm-icon" style="background:var(--danger-light);color:var(--danger);">!</div>
      <h2 style="font-family:'DM Serif Display',serif;font-size:1.5rem;font-weight:400;margin-bottom:0.5rem;">Already updated</h2>
      <p style="font-size:0.88rem;color:var(--muted);line-height:1.6;">Looks like the rota has already moved on. No action needed.</p>
      <button class="confirm-btn" onclick="window.location.href='${APP_URL}'" style="margin-top:1rem;">View rota</button>
    `;
  }
}

checkConfirmPage();
render();