import 'server-only';

interface IceServer { urls: string | string[]; username?: string; credential?: string }

/** Helps two phones find each other when their networks allow a direct connection. */
const DIRECT: IceServer = { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] };
/** Passwords last a day. New ones are fetched long before that. */
const LIFE_S = 86_400;
const KEEP_MS = 3_600_000;
const WAIT_MS = 3000;

let kept: { servers: IceServer[]; until: number } | undefined;
let loading: Promise<IceServer[]> | undefined;

function ownRelay(): IceServer[] {
  const urls = (process.env.TURN_URLS ?? '').split(',').map((item) => item.trim()).filter(Boolean);
  return urls.length ? [{ urls, username: process.env.TURN_USERNAME ?? '', credential: process.env.TURN_CREDENTIAL ?? '' }] : [];
}

async function fetchRelay(): Promise<IceServer[]> {
  const { CLOUDFLARE_TURN_KEY_ID: key, CLOUDFLARE_TURN_TOKEN: token, METERED_TURN_URL: metered } = process.env;
  const options = { cache: 'no-store', signal: AbortSignal.timeout(WAIT_MS) } as const;
  let response: Response;
  if (key && token) {
    response = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(key.trim())}/credentials/generate-ice-servers`, {
      ...options, method: 'POST', headers: { Authorization: `Bearer ${token.trim()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: LIFE_S }),
    });
  } else if (metered) {
    response = await fetch(metered.trim(), options);
  } else {
    return [];
  }
  if (!response.ok) throw new Error(`status ${response.status}`);
  const body = await response.json();
  const servers: IceServer[] = Array.isArray(body) ? body : body.iceServers;
  // Without a password it is only another way to find a direct connection.
  return servers.filter((server) => server.username && server.credential).map(({ urls, username, credential }) => ({ urls, username, credential }));
}

/** The servers a call may use. When no direct connection is possible, as on many mobile networks, the sound goes through a relay (TURN). */
export async function iceServers(): Promise<IceServer[]> {
  if (!kept || kept.until < Date.now()) {
    loading ??= fetchRelay()
      .then((servers) => {
        kept = { servers, until: Date.now() + KEEP_MS };
        return servers;
      })
      .catch((error) => {
        // The address can hold a key, so only the reason is written down.
        console.error('No call relay:', (error as Error).message);
        return kept?.servers ?? [];
      })
      .finally(() => (loading = undefined));
    return [DIRECT, ...ownRelay(), ...(await loading)];
  }
  return [DIRECT, ...ownRelay(), ...kept.servers];
}
