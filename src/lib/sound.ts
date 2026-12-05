let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Synthesizes a clean kitchen pass chime via Web Audio API (no external audio assets).
 */
export function playKitchenChime(kind: 'new' | 'rush' | 'ready' = 'new'): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const tones =
    kind === 'rush'
      ? [
          { freq: 880, start: 0, dur: 0.12 },
          { freq: 1174.66, start: 0.14, dur: 0.14 },
          { freq: 1318.51, start: 0.3, dur: 0.22 },
        ]
      : kind === 'ready'
        ? [
            { freq: 659.25, start: 0, dur: 0.14 },
            { freq: 987.77, start: 0.15, dur: 0.24 },
          ]
        : [
            { freq: 587.33, start: 0, dur: 0.13 },
            { freq: 880, start: 0.14, dur: 0.22 },
          ];

  for (const t of tones) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(t.freq, now + t.start);

    gain.gain.setValueAtTime(0.001, now + t.start);
    gain.gain.exponentialRampToValueAtTime(0.18, now + t.start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + t.start + t.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + t.start);
    osc.stop(now + t.start + t.dur + 0.02);
  }
}
