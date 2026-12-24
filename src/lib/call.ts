import { post } from './api';
import { t } from './i18n';
import { UserError } from './session';
import { ring } from './sound';
import { createStore } from './store';
import type { CallEvent, CallInfo, CallSignal } from './types';

/*
 * Audio calls. The sound goes straight from phone to phone (WebRTC). The server only passes the
 * connection details on. In a group everyone connects to everyone: whoever joins later calls the
 * people who are already there.
 */
export type Phase = 'idle' | 'incoming' | 'outgoing' | 'connecting' | 'active' | 'ended';
export interface CallState {
  phase: Phase;
  call: CallInfo | null;
  /** Whom this person is calling, before the server has answered. */
  room: string;
  /** The others in the call. */
  people: string[];
  /** Those whose sound arrives. */
  linked: string[];
  speaking: string[];
  muted: boolean;
  since: number | null;
  /** Why the call ended. */
  note: string;
  small: boolean;
}
const IDLE: CallState = { phase: 'idle', call: null, room: '', people: [], linked: [], speaking: [], muted: false, since: null, note: '', small: false };
const store = createStore<CallState>(IDLE);
export const useCall = store.use;
/** The group call that is going on, whether or not this person is in it. */
const group = createStore<CallInfo | null>(null);
export const useGroupCall = group.use;

const RING_MS = 40_000;
const BEAT_MS = 15_000;
/** Until everyone is connected the server is asked this often, in case live news got lost. */
const CHECK_MS = 2500;
/** Not connected after this long: try once more with new routes. */
const AGAIN_MS = 9000;
const LOST_MS = 2500;
const GIVE_UP_MS = 25_000;
const NOTE_MS = 2500;
const TALKING = 0.015;

const device = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `tab-${Math.random().toString(36).slice(2)}`;
let microphone: MediaStream | null = null;
let iceServers: RTCIceServer[] = [];
let stopRinging = () => {};
let ringTimer: ReturnType<typeof setTimeout> | undefined;
let noteTimer: ReturnType<typeof setTimeout> | undefined;
let beating: ReturnType<typeof setTimeout> | undefined;
/** This person's own id in the call. */
let self = '';
/** Signals already handled. Each can arrive twice: live, and with a beat. */
const heard = new Set<string>();
let listening: ReturnType<typeof setInterval> | undefined;
const peers = new Map<string, Peer>();

const patch = (changes: Partial<CallState>) => store.set((state) => ({ ...state, ...changes }));
export const inCall = () => ['outgoing', 'connecting', 'active'].includes(store.get().phase);
const callId = () => store.get().call?._id;
const step = <T = object>(type: string, body: object = {}) => post<T>('/api/call', { type, callId: callId(), device, ...body });
const add = (list: string[], id: string) => (list.includes(id) ? list : [...list, id]);
const newId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
const drop = (list: string[], id: string) => list.filter((item) => item !== id);

/** The connection to one other person. */
class Peer {
  private readonly pc = new RTCPeerConnection({ iceServers, bundlePolicy: 'max-bundle' });
  private readonly audio = new Audio();
  private early: RTCIceCandidateInit[] = [];
  private outgoing: RTCIceCandidateInit[] = [];
  private outgoingTimer?: ReturnType<typeof setTimeout>;
  private receiving: Promise<unknown> = Promise.resolve();
  private sending: Promise<unknown> = Promise.resolve();
  private lostTimer?: ReturnType<typeof setTimeout>;
  private giveUpTimer?: ReturnType<typeof setTimeout>;
  private againTimer?: ReturnType<typeof setTimeout>;
  private closed = false;

  /** `link` names this connection, so that signals of an older one are not mixed in. Whoever offers chooses it. */
  constructor(readonly id: string, private offering: boolean, public link = offering ? newId() : '') {
    this.audio.autoplay = true;
    microphone?.getTracks().forEach((track) => this.pc.addTrack(track, microphone!));
    this.pc.ontrack = ({ streams, track }) => {
      this.audio.srcObject = streams[0] ?? new MediaStream([track]);
      this.play();
    };
    this.pc.onicecandidate = ({ candidate }) => {
      if (!candidate) return;
      this.outgoing.push(candidate.toJSON());
      // Several come at once. One request carries them all.
      this.outgoingTimer ??= setTimeout(() => {
        this.outgoingTimer = undefined;
        this.send({ candidates: this.outgoing as CallSignal['candidates'] });
        this.outgoing = [];
      }, 80);
    };
    this.pc.onconnectionstatechange = () => this.changed();
    this.wait();
    this.againTimer = setTimeout(() => this.offering && this.reconnect(), AGAIN_MS);
    if (offering) void this.offer();
  }

  /** Some phones allow sound only after a touch. */
  private play() {
    this.audio.play().catch(() => {
      if (!this.closed) window.addEventListener('pointerdown', () => !this.closed && this.play(), { once: true });
    });
  }

  /** The sound level of this person, from 0 to 1. */
  get level() {
    return this.pc.getReceivers()[0]?.getSynchronizationSources?.()[0]?.audioLevel ?? 0;
  }
  get connected() {
    return this.pc.connectionState === 'connected';
  }

  private send(signal: CallSignal) {
    const data = { ...signal, id: newId(), link: this.link };
    this.sending = this.sending.then(async () => {
      for (const pause of [0, 500, 1500]) {
        if (this.closed) return;
        if (pause) await new Promise((done) => setTimeout(done, pause));
        try {
          return await step('signal', { to: this.id, data });
        } catch (error) {
          if (error instanceof UserError) return;
        }
      }
    });
  }

  private async offer(restart = false) {
    try {
      await this.pc.setLocalDescription(await this.pc.createOffer({ iceRestart: restart }));
      this.send({ sdp: { type: 'offer', sdp: this.pc.localDescription?.sdp } });
    } catch (error) {
      if (!this.closed) console.error('Call offer failed', error);
    }
  }

  receive(data: CallSignal) {
    this.receiving = this.receiving.then(() => this.handle(data)).catch((error) => !this.closed && console.error('Call signal failed', error));
  }

  private async handle({ sdp, candidates, restart }: CallSignal) {
    if (this.closed) return;
    if (restart) {
      this.offering = true;
      await this.offer(true);
    }
    if (sdp && (sdp.type === 'offer' || this.pc.signalingState === 'have-local-offer')) {
      await this.pc.setRemoteDescription(sdp);
      if (sdp.type === 'offer') {
        this.offering = false;
        await this.pc.setLocalDescription(await this.pc.createAnswer());
        this.send({ sdp: { type: 'answer', sdp: this.pc.localDescription?.sdp } });
      }
    }
    // Candidates can overtake the description they belong to. Those that do not fit yet wait for the next one.
    const waiting = [...this.early, ...(candidates ?? [])];
    this.early = [];
    for (const candidate of waiting) {
      if (!this.pc.remoteDescription) this.early.push(candidate);
      else await this.pc.addIceCandidate(candidate).catch(() => this.early.push(candidate));
    }
  }

  reconnect() {
    if (this.closed || this.connected) return;
    if (this.offering) void this.offer(true);
    else this.send({ restart: true });
  }

  private wait() {
    this.giveUpTimer ??= setTimeout(() => {
      if (!this.closed && !store.get().call?.isGroup) void hangUp(t`Could not connect the call. Try another network.`);
    }, GIVE_UP_MS);
  }

  private changed() {
    if (this.closed) return;
    clearTimeout(this.lostTimer);
    if (this.connected) {
      clearTimeout(this.giveUpTimer);
      this.giveUpTimer = undefined;
      const { linked, since } = store.get();
      patch({ phase: 'active', linked: add(linked, this.id), since: since ?? Date.now() });
      return;
    }
    if (this.pc.connectionState === 'disconnected' || this.pc.connectionState === 'failed') {
      patch({ linked: drop(store.get().linked, this.id) });
      this.wait();
      // For example when a phone changes from Wi-Fi to mobile data.
      this.lostTimer = setTimeout(() => this.reconnect(), this.pc.connectionState === 'failed' ? 0 : LOST_MS);
    }
  }

  close() {
    this.closed = true;
    clearTimeout(this.lostTimer);
    clearTimeout(this.giveUpTimer);
    clearTimeout(this.outgoingTimer);
    clearTimeout(this.againTimer);
    this.pc.close();
    this.audio.srcObject = null;
  }
}

function connect(id: string, offering: boolean, link?: string) {
  peers.get(id)?.close();
  const peer = new Peer(id, offering, link);
  peers.set(id, peer);
  patch({ people: add(store.get().people, id) });
  return peer;
}

function disconnect(id: string) {
  peers.get(id)?.close();
  peers.delete(id);
  const { people, linked } = store.get();
  patch({ people: drop(people, id), linked: drop(linked, id) });
}

/** Someone joined. They send the first signal, so this side only gets ready. */
function expect(id: string) {
  silence();
  if (!peers.has(id)) connect(id, false);
  if (store.get().phase !== 'active') patch({ phase: 'connecting' });
}

function hear(from: string, data: CallSignal) {
  if (data.id) {
    if (heard.has(data.id)) return;
    heard.add(data.id);
  }
  silence();
  let peer = peers.get(from);
  if (peer && !peer.link) peer.link = data.link ?? '';
  // Another link with an offer is a new connection. Without one it is a late signal of an old connection.
  if (peer && data.link && peer.link !== data.link) {
    if (data.sdp?.type !== 'offer') return;
    peer = undefined;
  }
  (peer ?? connect(from, false, data.link)).receive(data);
}

async function openMicrophone() {
  if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') throw new UserError(t`Calls work only on a secure (https) address in a current browser.`);
  try {
    microphone = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (error) {
    const name = (error as DOMException).name;
    if (name === 'NotAllowedError') throw new UserError(t`Allow the microphone for this website, then call again.`);
    if (name === 'NotFoundError') throw new UserError(t`No microphone was found.`);
    throw new UserError(t`The microphone is being used by another app.`);
  }
}

/** Creating the first connection takes most of a second. Doing it while the phone rings makes the answer quick. */
async function warmUp() {
  if (typeof RTCPeerConnection === 'undefined') return;
  const pc = new RTCPeerConnection();
  try {
    pc.createDataChannel('');
    await pc.setLocalDescription(await pc.createOffer({ offerToReceiveAudio: true }));
  } catch {
    // The real connection reports its own problems.
  } finally {
    pc.close();
  }
}

function silence() {
  stopRinging();
  stopRinging = () => {};
  clearTimeout(ringTimer);
}

/** Closes the notification of a call on this device. */
function clearNotification(id?: string) {
  if (!id || !('serviceWorker' in navigator)) return;
  void navigator.serviceWorker.getRegistration()
    .then((worker) => worker?.getNotifications({ tag: `call-${id}` }))
    .then((shown) => shown?.forEach((item) => item.close()))
    .catch(() => {});
}

function close(note: string) {
  silence();
  clearTimeout(beating);
  clearInterval(listening);
  heard.clear();
  peers.forEach((peer) => peer.close());
  peers.clear();
  microphone?.getTracks().forEach((track) => track.stop());
  microphone = null;
  clearNotification(callId());
  clearTimeout(noteTimer);
  if (!note) return store.set(IDLE);
  patch({ phase: 'ended', note, people: [], linked: [], speaking: [], small: false });
  noteTimer = setTimeout(() => store.get().phase === 'ended' && store.set(IDLE), NOTE_MS);
}

interface Entry { call: CallInfo; peers: string[]; iceServers: RTCIceServer[] }

function entered({ call, peers: others, iceServers: servers }: Entry) {
  iceServers = servers;
  self = call.people.find((id) => !others.includes(id)) ?? '';
  patch({ call, phase: others.length ? 'connecting' : 'outgoing' });
  if (call.isGroup) group.set(call);
  others.forEach((id) => connect(id, true));
  if (others.length) silence();
  else ringTimer = setTimeout(() => store.get().phase === 'outgoing' && void hangUp(t`No answer`), RING_MS);
  nextBeat();
  clearInterval(listening);
  listening = setInterval(() => {
    const speaking = [...peers.values()].filter((peer) => peer.level > TALKING).map((peer) => peer.id);
    if (speaking.join() !== store.get().speaking.join()) patch({ speaking });
  }, 300);
}

function nextBeat() {
  clearTimeout(beating);
  const settled = peers.size > 0 && [...peers.values()].every((peer) => peer.connected);
  beating = setTimeout(beat, settled ? BEAT_MS : CHECK_MS);
}

interface Beat { ended?: boolean; people?: string[]; signals?: { from: string; data: CallSignal }[] }

/** Keeps this person in the call and catches up on everything the live connection may have missed. */
async function beat() {
  const id = callId();
  const { ended, people, signals } = await step<Beat>('beat').catch((): Beat => ({}));
  if (!inCall() || callId() !== id) return;
  nextBeat();
  if (ended) return close(t`Call ended`);
  if (!people) return;
  people.filter((person) => person !== self && !peers.has(person)).forEach(expect);
  signals?.filter(({ from, data }) => data.id && people.includes(from)).forEach(({ from, data }) => hear(from, data));
  for (const peer of [...peers.values()]) if (!people.includes(peer.id) && !peer.connected) disconnect(peer.id);
}

/** Starts a call with one person, or with the whole mess when room is "group". Must run from a click. */
export async function placeCall(room: string) {
  if (inCall() || store.get().phase === 'incoming') return;
  clearTimeout(noteTimer);
  store.set({ ...IDLE, phase: 'outgoing', room });
  try {
    await openMicrophone();
    if (store.get().phase !== 'outgoing') return stopMicrophone();
    stopRinging = ring('outgoing');
    void warmUp();
    const entry = await post<Entry>('/api/call', { type: 'start', room, device });
    if (store.get().phase !== 'outgoing') {
      // Hung up before the server had answered.
      void post('/api/call', { type: 'leave', callId: entry.call._id, device }).catch(() => {});
      return;
    }
    entered(entry);
  } catch (error) {
    if (store.get().phase !== 'idle') close(error instanceof UserError ? error.message : t`Could not reach the server.`);
  }
}

const stopMicrophone = () => {
  microphone?.getTracks().forEach((track) => track.stop());
  microphone = null;
};

/** Answers the call that is ringing, or joins a group call. Must run from a click. */
export async function answer(call = store.get().call) {
  if (!call || inCall()) return;
  silence();
  store.set({ ...IDLE, phase: 'connecting', call, room: call.isGroup ? 'group' : call.caller._id });
  try {
    await openMicrophone();
    if (callId() !== call._id || !inCall()) return stopMicrophone();
    const entry = await step<Entry>('join');
    if (callId() !== call._id || !inCall()) return;
    clearNotification(call._id);
    entered(entry);
  } catch (error) {
    if (callId() === call._id) close(error instanceof UserError ? error.message : t`Could not reach the server.`);
  }
}

export function decline() {
  if (store.get().phase !== 'incoming') return;
  void step('decline').catch(() => {});
  close('');
}

export async function hangUp(note = '') {
  if (callId()) void step('leave').catch(() => {});
  close(note);
}

export function toggleMute() {
  const muted = !store.get().muted;
  microphone?.getAudioTracks().forEach((track) => (track.enabled = !muted));
  patch({ muted });
}
export const setSmall = (small: boolean) => patch({ small });

function ringing(call: CallInfo) {
  if (store.get().phase !== 'idle' && store.get().phase !== 'ended') return;
  clearTimeout(noteTimer);
  store.set({ ...IDLE, phase: 'incoming', call });
  stopRinging = ring('incoming');
  void warmUp();
  ringTimer = setTimeout(() => store.get().phase === 'incoming' && close(''), RING_MS + 5000);
}

export function onCallEvent(event: CallEvent, meId: string) {
  if (event.type === 'ring') {
    if (event.call.isGroup) group.set(event.call);
    if (event.call.caller._id !== meId) ringing(event.call);
    return;
  }
  if (event.type === 'ended' && group.get()?._id === event.callId) group.set(null);
  const current = group.get();
  if (current?._id === event.callId && (event.type === 'joined' || event.type === 'left')) {
    group.set({ ...current, people: event.type === 'joined' ? add(current.people, event.userId) : drop(current.people, event.userId) });
  }
  if (event.callId !== callId()) return;
  const { phase } = store.get();

  if (event.type === 'answered') {
    if (event.device === device) return;
    if (phase === 'incoming') close('');
    else if (inCall() && event.device) close(t`The call moved to your other device`);
  } else if (event.type === 'ended') {
    if (phase === 'incoming') close('');
    else if (inCall()) close(event.reason === 'declined' ? t`Call declined` : event.reason === 'missed' ? t`No answer` : t`Call ended`);
  } else if (!inCall()) {
    return;
  } else if (event.type === 'joined') {
    if (event.userId === meId) return;
    expect(event.userId);
  } else if (event.type === 'left') {
    disconnect(event.userId);
  } else if (event.type === 'signal') {
    hear(event.from, event.data);
  }
}

/** While a call rings or runs, the live connection must stay open. */
export const callBusy = () => inCall() || store.get().phase === 'incoming';

/** Finds a call that began before this page was open, for example after touching a notification. */
export async function checkCalls() {
  const response = await fetch('/api/call').catch(() => null);
  if (!response?.ok) return;
  const { ringing: call, group: running } = (await response.json()) as { ringing?: CallInfo; group?: CallInfo };
  group.set(running ?? null);
  if (call) ringing(call);
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    if (inCall() && callId()) navigator.sendBeacon('/api/call', JSON.stringify({ type: 'leave', callId: callId(), device }));
  });
}
