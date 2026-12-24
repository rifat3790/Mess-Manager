import toast from 'react-hot-toast';
import { t } from './i18n';

/** The clipboard API needs https, so a page opened over a local address uses the older way. */
async function write(value: string) {
  if (navigator.clipboard) return navigator.clipboard.writeText(value);
  const field = document.createElement('textarea');
  field.value = value;
  field.style.cssText = 'position:fixed;opacity:0';
  document.body.append(field);
  field.select();
  const copied = document.execCommand('copy');
  field.remove();
  if (!copied) throw new Error('copy');
}

export const copyText = (value: string, done: string) =>
  write(value).then(
    () => (toast.success(done), true),
    () => (toast.error(t`Could not copy`), false),
  );
