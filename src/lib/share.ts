import toast from 'react-hot-toast';
import { t } from './i18n';

/** Opens the phone's share menu, or WhatsApp on a computer. */
export async function share(text: string) {
  try {
    if (navigator.share) await navigator.share({ text });
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  } catch (error) {
    if ((error as Error).name !== 'AbortError') toast.error(t`Could not share`);
  }
}
