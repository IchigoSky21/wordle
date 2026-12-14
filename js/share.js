export const EMOJI = {
  normal: { correct: '🟩', present: '🟨', absent: '⬛' },
  high: { correct: '🟧', present: '🟦', absent: '⬛' },
};

export const COLORS = {
  normal: { correct: '#538d4e', present: '#b59f3b', absent: '#3a3a3c' },
  high: { correct: '#f5793a', present: '#85c0f9', absent: '#3a3a3c' },
};

export function shareHeader({ daily, dayNumber, modeLabel, categoryLabel }) {
  if (daily) return `Kata Harian #${dayNumber} · ${modeLabel}`;
  return categoryLabel ? `Latihan · Tema ${categoryLabel}` : `Latihan · ${modeLabel}`;
}

export function scoreLabel({ won, guessCount, maxGuesses }) {
  return `${won ? guessCount : 'X'}/${maxGuesses}`;
}

export function buildShareText({ header, score, evaluations, highContrast = false, url }) {
  const set = highContrast ? EMOJI.high : EMOJI.normal;
  const grid = evaluations.map((row) => row.map((s) => set[s]).join('')).join('\n');
  return `${header} ${score}\n${grid}\n${url}`;
}

const isAbort = (e) => e?.name === 'AbortError';

export async function shareText(text, nav = globalThis.navigator) {
  try {
    if (nav?.share) {
      await nav.share({ text });
      return 'shared';
    }
  } catch (e) {
    if (isAbort(e)) return 'cancelled';
  }
  try {
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(text);
      return 'copied';
    }
  } catch {
    // jatuh ke mode manual
  }
  return 'manual';
}

export function drawShareImage(canvas, { header, score, dateLabel, evaluations, highContrast = false }) {
  const colors = highContrast ? COLORS.high : COLORS.normal;
  const cols = evaluations[0]?.length ?? 5;
  const W = 1080;
  const pad = 80;
  const gap = 16;
  const tile = Math.min(120, Math.floor((W - pad * 2 - gap * (cols - 1)) / cols));
  const gridW = cols * tile + (cols - 1) * gap;
  const top = 280;
  const H = top + evaluations.length * (tile + gap) + 140;

  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#121213';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = 'bold 56px system-ui, sans-serif';
  ctx.fillText(header, W / 2, 130);
  ctx.font = '48px system-ui, sans-serif';
  ctx.fillText(score, W / 2, 200);

  const left = (W - gridW) / 2;
  evaluations.forEach((row, r) => row.forEach((s, c) => {
    ctx.fillStyle = colors[s];
    ctx.fillRect(left + c * (tile + gap), top + r * (tile + gap), tile, tile);
  }));

  ctx.fillStyle = '#9a9a9a';
  ctx.font = '36px system-ui, sans-serif';
  ctx.fillText(dateLabel, W / 2, H - 60);
}

export async function shareImage(canvas, filename, nav = globalThis.navigator) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  const file = new File([blob], filename, { type: 'image/png' });
  try {
    if (nav?.canShare?.({ files: [file] })) {
      await nav.share({ files: [file] });
      return 'shared';
    }
  } catch (e) {
    if (isAbort(e)) return 'cancelled';
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return 'downloaded';
}
