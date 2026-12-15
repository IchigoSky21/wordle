export function evaluateGuess(guess, answer) {
  if (guess.length !== answer.length) throw new RangeError('Panjang tebakan dan jawaban berbeda');
  const result = new Array(answer.length).fill('absent');
  const remaining = new Map();
  // Lintasan 1: huruf di posisi benar; hitung sisa huruf jawaban.
  for (let i = 0; i < answer.length; i++) {
    if (guess[i] === answer[i]) result[i] = 'correct';
    else remaining.set(answer[i], (remaining.get(answer[i]) ?? 0) + 1);
  }
  // Lintasan 2: kuning hanya selama huruf itu masih tersisa (menangani huruf ganda).
  for (let i = 0; i < answer.length; i++) {
    if (result[i] === 'correct') continue;
    const left = remaining.get(guess[i]) ?? 0;
    if (left > 0) {
      result[i] = 'present';
      remaining.set(guess[i], left - 1);
    }
  }
  return result;
}

export function createGame({ answer, maxGuesses = 6 }) {
  return { answer, maxGuesses, guesses: [], evaluations: [], status: 'playing' };
}

export function submitGuess(state, guess, isValid) {
  if (state.status !== 'playing') return { state, error: 'game-over' };
  const word = guess.toLowerCase();
  if (word.length !== state.answer.length) return { state, error: 'too-short' };
  if (word !== state.answer && !isValid(word)) return { state, error: 'not-in-list' };
  const guesses = [...state.guesses, word];
  const evaluations = [...state.evaluations, evaluateGuess(word, state.answer)];
  const status = word === state.answer ? 'won' : guesses.length >= state.maxGuesses ? 'lost' : 'playing';
  return { state: { ...state, guesses, evaluations, status } };
}

const RANK = { absent: 1, present: 2, correct: 3 };

export function letterStates(state) {
  const out = {};
  state.guesses.forEach((guess, gi) => {
    [...guess].forEach((ch, i) => {
      const s = state.evaluations[gi][i];
      if (!out[ch] || RANK[s] > RANK[out[ch]]) out[ch] = s;
    });
  });
  return out;
}

// Bersihkan teks dari keyboard HP: huruf kecil, buang aksen/spasi/angka, potong ke panjang kata.
export function normalizeTyped(value, maxLength) {
  return value.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '').slice(0, maxLength);
}
