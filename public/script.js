const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

async function api(url, method = 'GET', body) {
  const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Server error');
  return res.status === 204 ? null : res.json();
}

async function run(fn) {
  $('#message').textContent = '';
  try { await fn(); await load(); }
  catch (e) { $('#message').textContent = e.message; }
}

async function load() {
  const apps = await api('/api/apps');
  apps.sort((a, b) => b.updateAvailable - a.updateAvailable);
  const n = apps.filter(a => a.updateAvailable).length;
  $('#summary').textContent = !apps.length ? 'Add first app below:' : `Available updates: ${n}`;
  $('#list').innerHTML = apps.map(a => `
    <li class="${a.updateAvailable ? 'update' : a.error || !a.latest ? 'error' : ''}">
      <div>
        <strong>${esc(a.name)}</strong> <small>${esc(a.repo)}</small>
        <div>Current version: ${esc(a.installed)}, latest:
          ${a.latest ? `<a href="${esc(a.release_url)}" target="_blank" rel="noopener">${esc(a.latest)}</a>` : 'unknown'}</div>
        <div class="status">${a.error ? esc(a.error) : a.updateAvailable ? 'New version available' : 'Up to date'}</div>
        <small>Checked: ${a.checked_at ? new Date(a.checked_at).toLocaleString('en-EN') : 'not yet'}</small>
      </div>
      <div class="actions">
        <button data-act="edit" data-id="${a.id}" data-v="${esc(a.installed)}">Change version</button>
        <button data-act="delete" data-id="${a.id}">Delete</button>
      </div>
    </li>`).join('');
}

$('#add').onsubmit = e => {
  e.preventDefault();
  run(async () => {
    await api('/api/apps', 'POST', Object.fromEntries(new FormData(e.target)));
    e.target.reset();
  });
};

$('#list').onclick = e => {
  const b = e.target.closest('button');
  if (!b) return;
  const { act, id, v } = b.dataset;
  if (act === 'edit') {
    const installed = prompt('Current version:', v);
    if (installed) run(() => api(`/api/apps/${id}`, 'PATCH', { installed }));
  } else if (confirm('Usunąć aplikację z listy?')) {
    run(() => api(`/api/apps/${id}`, 'DELETE'));
  }
};

$('#check').onclick = () => run(() => api('/api/check', 'POST'));
run(async () => {});
setInterval(() => load().catch(() => {}), 60000);