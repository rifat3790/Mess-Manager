import { soundIsOn } from '@/context/PreferencesContext';

let context: AudioContext | undefined;

/** Browsers allow sound only after the first touch or key press. */
export function unlockSound() {
  const unlock = () => {
    context ??= new AudioContext();
    void context.resume();
  };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
  return () => {
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
}

/** Two soft bell notes, made here so that there is no sound file to download. */
export function chime() {
  if (!soundIsOn() || !context || context.state !== 'running') return;
  const start = context.currentTime + 0.02;
  for (const [index, note] of [783.99, 1174.66].entries()) {
    // A quieter octave above gives each note its bell-like edge.
    for (const [ratio, level] of [[1, 0.16], [2.01, 0.05]]) {
      const from = start + index * 0.13;
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.frequency.value = note * ratio;
      volume.gain.setValueAtTime(0, from);
      volume.gain.linearRampToValueAtTime(level, from + 0.012);
      volume.gain.exponentialRampToValueAtTime(0.0001, from + 0.75);
      tone.connect(volume).connect(context.destination);
      tone.start(from);
      tone.stop(from + 0.8);
    }
  }
}
