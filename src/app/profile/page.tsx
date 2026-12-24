'use client';

import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { BellRing, Download, KeyRound, LogOut } from 'lucide-react';
import { updateName } from '@/app/actions/profileActions';
import { useInstall } from '@/components/shell/InstallPrompt';
import { Avatar, Badge, Button, Card, Field, Input, PageHeader, Segments, Switch } from '@/components/ui';
import { useAuth, useMe } from '@/context/AuthContext';
import { usePreferences } from '@/context/PreferencesContext';
import { useAct } from '@/lib/data';
import { loadAuth } from '@/lib/firebase';
import { ROLE_LABEL } from '@/lib/format';
import { LANGUAGES, t } from '@/lib/i18n';
import { disablePush, enablePush, pushState, type PushState, testPush } from '@/lib/push';
import { chime } from '@/lib/sound';

export default function ProfilePage() {
  const me = useMe();
  const { signOut } = useAuth();
  const { language, theme, sound, set } = usePreferences();
  const { available, install } = useInstall();
  const { act, busy } = useAct();
  const [name, setName] = useState(me.name);

  const rename = (event: FormEvent) => {
    event.preventDefault();
    void act('name', () => updateName(name), t`Name changed`);
  };
  const reset = () =>
    act('reset', async () => {
      const { auth, sdk } = await loadAuth();
      await sdk.sendPasswordResetEmail(auth, me.email);
      return { success: true };
    }, t`Link sent. Check your inbox and spam folder.`);

  return (
    <>
      <PageHeader title={t`My profile`} />
      <div className="grid items-start gap-4 *:min-w-0 lg:grid-cols-2 2xl:grid-cols-3">
        <Card order={0} className="p-4 sm:p-6">
          <div className="flex items-center gap-4">
            <Avatar name={me.name} photo={me.photoURL} className="size-16 text-2xl" />
            <div className="min-w-0">
              <h2 className="truncate text-xl">{me.name}</h2>
              <p className="truncate text-muted">{me.email}</p>
              <Badge tone="brand" className="mt-1">{ROLE_LABEL[me.role]}</Badge>
            </div>
          </div>
          <form onSubmit={rename} className="mt-6 flex items-end gap-3">
            <div className="min-w-0 flex-1"><Field label={t`Name`}><Input required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} /></Field></div>
            <Button type="submit" busy={busy === 'name'} disabled={!name.trim() || name.trim() === me.name}>{t`Save`}</Button>
          </form>
        </Card>

        <Card order={1} className="space-y-5 p-4 sm:p-6">
          <h2 className="text-base">{t`Look and language`}</h2>
          <div>
            <p className="mb-1.5 font-medium text-ink">{t`Language`}</p>
            <Segments label={t`Language`} value={language} onChange={(value) => set('language', value)} options={LANGUAGES} />
          </div>
          <div>
            <p className="mb-1.5 font-medium text-ink">{t`Theme`}</p>
            <Segments label={t`Theme`} value={theme} onChange={(value) => set('theme', value)} options={[{ value: 'light', label: t`Light` }, { value: 'dark', label: t`Dark` }, { value: 'system', label: t`Same as device` }]} />
          </div>
          <p className="text-sm text-muted">{t`Saved with your account, for all your devices.`}</p>
        </Card>

        <Card order={2} className="p-4 sm:p-6">
          <h2 className="text-base">{t`Notifications`}</h2>
          <PushSwitch />
          <div className="border-t border-line">
            <Switch label={t`Sound and vibration`} hint={t`While the app is open. When it is closed, the phone's own settings decide.`} checked={sound} onChange={(value) => { set('sound', value); if (value) chime(); }} />
          </div>
        </Card>

        <Card order={3} className="grid gap-2 p-4 sm:p-6">
          <h2 className="mb-1 text-base">{t`Account`}</h2>
          <Button variant="secondary" icon={KeyRound} busy={busy === 'reset'} onClick={reset}>{t`Send a link to change my password`}</Button>
          {available && <Button variant="secondary" icon={Download} onClick={install}>{t`Install app`}</Button>}
          <Button variant="dangerGhost" icon={LogOut} onClick={signOut}>{t`Log out`}</Button>
        </Card>
      </div>
    </>
  );
}

function PushSwitch() {
  const [state, setState] = useState<PushState | null>(null);
  const { act, busy } = useAct();
  const check = useCallback(() => pushState().then(setState).catch(() => setState('unsupported')), []);
  useEffect(() => void check(), [check]);

  const help = {
    unsupported: t`This browser cannot receive notifications.`,
    'install-first': t`On an iPhone, add the app to the home screen first. Then turn this on inside the app.`,
    blocked: t`Notifications are blocked. Allow them for this site in the browser settings.`,
    off: t`Meals, deposits, expenses and messages, even when the app is closed`,
    on: t`Meals, deposits, expenses and messages, even when the app is closed`,
  };
  return (
    <>
      <Switch
        label={t`On this device`} hint={state ? help[state] : ' '} checked={state === 'on'} disabled={busy === 'push' || (state !== 'on' && state !== 'off')}
        onChange={async (value) => { await act('push', value ? enablePush : disablePush, value ? t`Notifications are on` : t`Notifications are off`); await check(); }}
      />
      {state === 'on' && (
        <div className="mb-3 space-y-2">
          <Button size="sm" variant="secondary" icon={BellRing} busy={busy === 'test'} onClick={() => act('test', testPush, t`Sent. If it does not appear, allow notifications for this browser in the phone or computer settings and turn off Do not disturb.`)}>{t`Send a test`}</Button>
          <p className="text-sm text-muted">{t`No sound or vibration? Open the phone's settings, then Apps, this app or your browser, Notifications, and allow both.`}</p>
        </div>
      )}
    </>
  );
}
