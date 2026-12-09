import { api, setToken } from './api.js';
import { $, $$ } from './ui/common.js';
export function initAuth(onSuccess) {
  const err = $('#auth-error');
  $$('#auth-tabs .tab').forEach(t => t.onclick = () => { $$('#auth-tabs .tab').forEach(x => x.classList.toggle('active', x === t)); $('#form-login').classList.toggle('hidden', t.dataset.tab !== 'login'); $('#form-register').classList.toggle('hidden', t.dataset.tab !== 'register'); err.textContent = ''; });
  const submit = (form, path) => form.addEventListener('submit', async e => {
    e.preventDefault(); err.textContent = ''; const btn = $('button[type=submit]', form); btn.disabled = true;
    try { const body = Object.fromEntries(new FormData(form)); const r = await api(path, body); setToken(r.token); await onSuccess(r.user); }
    catch (ex) { err.textContent = ex.message; } finally { btn.disabled = false; }
  });
  submit($('#form-login'), '/auth/login'); submit($('#form-register'), '/auth/register');
}
