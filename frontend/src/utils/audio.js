// Small Web Audio helper — plays a pleasant two-note chime on approval events.
// No external mp3 file needed (works offline as PWA).
let ctxCache = null;

const getCtx = () => {
  if (typeof window === 'undefined') return null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctxCache) ctxCache = new AC();
    return ctxCache;
  } catch (_) {
    return null;
  }
};

const playTone = (freq, startAt, durMs = 220, gainPeak = 0.18) => {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, startAt);
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(gainPeak, startAt + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + durMs / 1000);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + durMs / 1000 + 0.02);
};

export const playApprovalSound = () => {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    // C5 → E5 pleasant two-note chime (success feel)
    playTone(523.25, now, 240, 0.20);
    playTone(659.25, now + 0.18, 300, 0.22);
  } catch (err) {
    console.debug('Approval sound failed:', err?.message);
  }
};

export const playRejectionSound = () => {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    if (ctx.state === 'suspended') ctx.resume();
    const now = ctx.currentTime;
    // Two low tones descending — subtle negative feedback
    playTone(392.0, now, 220, 0.16);
    playTone(311.13, now + 0.16, 260, 0.18);
  } catch (err) {
    console.debug('Rejection sound failed:', err?.message);
  }
};
