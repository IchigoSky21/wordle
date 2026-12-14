export const STATUS_LABEL = { correct: 'benar', present: 'ada, posisi salah', absent: 'tidak ada' };

const $ = (id) => document.getElementById(id);

export function renderBoard({ length, maxGuesses, guesses, evaluations, current, revealRow = -1 }) {
  const board = $('board');
  board.style.setProperty('--cols', length);
  board.replaceChildren();
  for (let r = 0; r < maxGuesses; r++) {
    const row = document.createElement('div');
    row.className = 'row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', `Tebakan ${r + 1}`);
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

export function renderStats(stats, streak) {
  const winPct = stats.played ? Math.round((stats.wins / stats.played) * 100) : 0;
  const max = Math.max(1, ...stats.dist);
  const bars = stats.dist
    .map((n, i) => `<li><span>${i + 1}</span><i style="width:${Math.max(8, (n / max) * 100)}%">${n}</i></li>`)
    .join('');
  $('stats-body').innerHTML = `
    <div class="stat-grid">
      <div><b>${stats.played}</b><span>Dimainkan</span></div>
      <div><b>${winPct}%</b><span>Menang</span></div>
      <div><b>${streak}</b><span>Streak</span></div>
      <div><b>${stats.maxStreak}</b><span>Streak terbaik</span></div>
    </div>
    <h3>Distribusi tebakan</h3>
    <ol class="dist">${bars}</ol>`;
}

export function renderStatsNote(text) {
  const p = document.createElement('p');
  p.className = 'note';
  p.textContent = text;
  $('stats-body').replaceChildren(p);
}

export function renderResult(result) {
  const el = $('result-body');
  el.replaceChildren();
  if (!result) return;
  const p = document.createElement('p');
  p.className = 'result';
  p.textContent = result.won ? 'Hebat! Tebakanmu benar.' : `Jawabannya: ${result.answer.toUpperCase()}`;
  el.append(p);
  if (result.breakdown) {
    const b = document.createElement('p');
    b.className = 'breakdown';
    b.textContent = result.breakdown;
    el.append(b);
  }
}
