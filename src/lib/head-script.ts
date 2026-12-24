/* Not a client module: the layout needs these texts on the server. */
export const PREFERENCES_STORE = 'preferences';

/** Sets the theme before the first paint, so that a dark page never flashes white. */
const theme = `try{var p=JSON.parse(localStorage.getItem('${PREFERENCES_STORE}')||'{}'),d=p.theme==='dark'||(p.theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.dataset.theme=d?'dark':'light';document.documentElement.lang=p.language||'en'}catch(e){}`;

/** The browser may offer installation before React has loaded, so keep the event for later. */
const install = `addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.installEvent=e;dispatchEvent(new Event('install-ready'))})`;

export const HEAD_SCRIPT = `${theme};${install}`;
