export const STATUS_LABEL = { correct: 'benar', present: 'ada, posisi salah', absent: 'tidak ada' };

const $ = (id) => document.getElementById(id);

export function renderBoard({ length, maxGuesses, guesses, evaluations, current, revealRow = -1, activeRow = -1 }) {
  const board = $('board');
  board.style.setProperty('--cols', length);
  board.replaceChildren();
  for (let r = 0; r < maxGuesses; r++) {
    const row = document.createElement('div');
    row.className = 'row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', `Tebakan ${r + 1}`);
    if (r === activeRow) row.classList.add('active');
    const word = r < guesses.length ? guesses[r] : r === guesses.length ? current : '';
    for (let c = 0; c < length; c++) {
      const tile = document.createElement('div');
      const ch = word[c] ?? '';
      tile.className = 'tile';
      tile.textContent = ch;
      if (ch) tile.classList.add('filled');
      const s = evaluations[r]?.[c];
      if (s) {
        tile.classList.add(s);
        tile.setAttribute('aria-label', `${ch.toUpperCase()}, ${STATUS_LABEL[s]}`);
        if (r === revealRow) {
          tile.classList.add('reveal');
          tile.style.animationDelay = `${c * 80}ms`;
        }
      }
      row.append(tile);
    }
    board.append(row);
  }
}

const KEY_ROWS = [
  [...'qwertyuiop'],
  [...'asdfghjkl'],
  ['enter', ...'zxcvbnm', 'backspace'],
];

export function renderKeyboard(states, onKey) {
  const kb = $('keyboard');
  kb.replaceChildren();
  for (const keys of KEY_ROWS) {
    const row = document.createElement('div');
    row.className = 'kb-row';
    for (const key of keys) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.key = key;
      if (key === 'enter') {
        btn.textContent = 'Enter';
        btn.className = 'key wide';
      } else if (key === 'backspace') {
        btn.textContent = '⌫';
        btn.className = 'key wide';
        btn.setAttribute('aria-label', 'Hapus');
      } else {
        btn.textContent = key;
        btn.className = `key ${states[key] ?? ''}`.trim();
      }
      row.append(btn);
    }
    kb.append(row);
  }
  kb.onclick = (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    btn.blur(); // agar Enter dari keyboard fisik tidak memicu tombol ini lagi
    onKey(btn.dataset.key);
  };
}

export function renderLetterStrip(states) {
  const el = $('letter-strip');
  el.replaceChildren();
  for (const ch of 'abcdefghijklmnopqrstuvwxyz') {
    const s = document.createElement('span');
    s.textContent = ch;
    if (states[ch]) {
      s.className = states[ch];
      s.setAttribute('aria-label', `${ch.toUpperCase()}, ${STATUS_LABEL[states[ch]]}`);
    }
    el.append(s);
  }
}

let toastTimer;
export function toast(msg, ms = 1800) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

export function shakeRow(index) {
  const row = $('board').children[index];
  if (!row) return;
  row.classList.remove('shake');
  void row.offsetWidth; // restart animasi
  row.classList.add('shake');
}

export function announce(msg) {
  $('announcer').textContent = msg;
}

export function showError(msg) {
  $('error-text').textContent = msg;
  $('error-box').hidden = false;
  $('board').hidden = true;
}

export function hideError() {
  $('error-box').hidden = true;
  $('board').hidden = false;
}

export function renderStats(stats, streak, highlightRow = 0) {
  const winPct = stats.played ? Math.round((stats.wins / stats.played) * 100) : 0;
  const max = Math.max(1, ...stats.dist);
  const bars = stats.dist
    .map((n, i) => `<li class="${i + 1 === highlightRow ? 'current' : ''}"><span>${i + 1}</span>`
      + `<i style="width:${Math.max(8, (n / max) * 100)}%">${n}</i></li>`)
    .join('');
  $('stats-body').innerHTML = `
    <div class="stat-grid">
      <div class="stat"><b>${stats.played}</b><span>Dimainkan</span></div>
      <div class="stat"><b>${winPct}%</b><span>Menang</span></div>
      <div class="stat"><b>${streak}</b><span>Streak</span></div>
      <div class="stat"><b>${stats.maxStreak}</b><span>Streak terbaik</span></div>
    </div>
    <h3 class="dist-title">Distribusi tebakan</h3>
    <ol class="dist">${bars}</ol>`;
}

export function renderStatsNote(text) {
  const p = document.createElement('p');
  p.className = 'note center';
  p.textContent = text;
  $('stats-body').replaceChildren(p);
}

const WIN_TITLES = ['Luar biasa!', 'Hebat sekali!', 'Mantap!', 'Bagus!', 'Lumayan!', 'Nyaris saja!'];

export function renderResult(result) {
  const el = $('result-body');
  el.replaceChildren();
  if (!result) return;
  const card = document.createElement('div');
  card.className = `result-card ${result.won ? 'won' : 'lost'}`;
  const title = document.createElement('p');
  title.className = 'result-title';
  title.textContent = result.won
    ? WIN_TITLES[Math.min(result.guessCount, WIN_TITLES.length) - 1]
    : 'Belum beruntung. Jawabannya:';
  const tiles = document.createElement('div');
  tiles.className = 'answer-tiles';
  tiles.setAttribute('aria-label', `Jawaban: ${result.answer.toUpperCase()}`);
  for (const ch of result.answer) {
    const t = document.createElement('span');
    t.className = 'mini-tile';
    t.textContent = ch;
    t.setAttribute('aria-hidden', 'true');
    tiles.append(t);
  }
  card.append(title, tiles);
  if (result.breakdown) {
    const b = document.createElement('p');
    b.className = 'breakdown';
    b.textContent = result.breakdown;
    card.append(b);
  }
  el.append(card);
}

export function setCountdown(text) {
  $('countdown').textContent = text;
}
