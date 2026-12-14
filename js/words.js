import { XOR_KEY } from './config.js';

function xor(text, key) {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    out += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  return out;
}

export function encodeWord(word, key = XOR_KEY) {
  return btoa(xor(word, key));
}

export function decodeWord(encoded, key = XOR_KEY) {
  return xor(atob(encoded), key);
}

export function decodeAnswers(raw) {
  return raw.map((item) => (typeof item === 'string'
    ? { word: decodeWord(item) }
    : { word: decodeWord(item.w), root: decodeWord(item.r), affix: item.a }));
}

const cache = new Map();
const defaultFetch = (...args) => fetch(...args);

async function fetchJSON(path, fetchFn) {
  if (cache.has(path)) return cache.get(path);
  const res = await fetchFn(path);
  if (!res.ok) throw new Error(`Gagal memuat ${path} (${res.status})`);
  const data = await res.json();
  cache.set(path, data);
  return data;
}

export async function loadAnswers(mode, fetchFn = defaultFetch) {
  return decodeAnswers(await fetchJSON(`data/answers-${mode}.json`, fetchFn));
}

export async function loadValidSet(length, fetchFn = defaultFetch) {
  return new Set(await fetchJSON(`data/valid-${length}.json`, fetchFn));
}

export async function loadTema(fetchFn = defaultFetch) {
  return fetchJSON('data/tema.json', fetchFn);
}
