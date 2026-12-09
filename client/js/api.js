let token = localStorage.getItem('bl_token') || null;
export const getToken = () => token;
export const setToken = t => { token = t; if (t) localStorage.setItem('bl_token', t); else localStorage.removeItem('bl_token'); };
export async function api(path, body, method) {
  const opt = { method: method || (body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json' } };
  if (token) opt.headers.Authorization = 'Bearer ' + token;
  if (body) opt.body = JSON.stringify(body);
  let res;
  try { res = await fetch('/api' + path, opt); } catch (e) { throw new Error('Sunucuya ulaşılamıyor.'); }
  let data = {}; try { data = await res.json(); } catch (e) {}
  if (!res.ok) { const err = new Error(data.error || 'Hata (' + res.status + ')'); err.status = res.status; err.banned = data.banned; throw err; }
  return data;
}
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
