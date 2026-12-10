import { api } from './api.js';
export const S = { user: null, mode: localStorage.getItem('bl_mode') || 'brawlball', session: null, room: null, inGame: false, queue: null, listeners: [] };
export function onUser(fn) { S.listeners.push(fn); }
export function setUser(u) { S.user = u; S.listeners.forEach(f => f(u)); }
export async function refreshUser() { const r = await api('/auth/me'); setUser(r.user); return r.user; }
