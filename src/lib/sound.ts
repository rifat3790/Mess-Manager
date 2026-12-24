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

/** Whether this page takes care of alerts itself. If not, the notification of the phone has to be heard. */
export const alertsHere = () => document.visibilityState === 'visible' && (!soundIsOn() || context?.state === 'running');

/** A bell and a short vibration. */
export function chime() {
  if (!soundIsOn()) return;
  if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([90, 50, 90]);
  if (context?.state === 'running') return bell(context);
  // A phone pauses the sound of an app that was in the background.
  const asked = Date.now();
  void context?.resume().then(() => context && Date.now() - asked < 1000 && bell(context)).catch(() => {});
}

/** Two soft notes, made here so that there is no sound file to download. */
function bell(context: AudioContext) {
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

function beep(notes: number[], from: number, length: number, level: number) {
  const volume = context!.createGain();
  volume.connect(context!.destination);
  volume.gain.setValueAtTime(0, from);
  volume.gain.linearRampToValueAtTime(level, from + 0.02);
  volume.gain.setValueAtTime(level, from + length - 0.06);
  volume.gain.linearRampToValueAtTime(0, from + length);
  for (const note of notes) {
    const tone = context!.createOscillator();
    tone.frequency.value = note;
    tone.connect(volume);
    tone.start(from);
    tone.stop(from + length);
  }
  return volume;
}

/** The sound of a call until someone answers. Returns a function that stops it. */
export function ring(kind: 'incoming' | 'outgoing') {
  const incoming = kind === 'incoming';
  let stopped = false;
  let playing: GainNode[] = [];
  let timer: ReturnType<typeof setInterval> | undefined;
  let release = () => {};
  const play = () => {
    // Browsers refuse this until the person has touched the page.
    if (incoming && navigator.userActivation?.hasBeenActive) navigator.vibrate?.([400, 200, 400]);
    if (context?.state !== 'running' || (incoming && !soundIsOn())) return;
    const now = context.currentTime + 0.03;
    playing = incoming
      ? [659.25, 830.61, 987.77, 830.61, 987.77].map((note, index) => beep([note, note * 2], now + index * 0.17, 0.16, 0.07))
      : [beep([440, 480], now, 1.2, 0.035)];
  };
  const begin = () => {
    if (stopped) return;
    play();
    timer = setInterval(play, incoming ? 2200 : 3600);
  };
  // With several tabs open, only one of them rings.
  if (incoming && navigator.locks) {
    void navigator.locks.request('ringing', { ifAvailable: true }, (lock) => {
      if (!lock || stopped) return;
      begin();
      return new Promise<void>((done) => (release = done));
    });
  } else begin();
  return () => {
    stopped = true;
    clearInterval(timer);
    playing.forEach((volume) => volume.disconnect());
    if (incoming && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(0);
    release();
  };
}
