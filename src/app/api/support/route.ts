import { endpoint } from '@/server/http';
import { readSupport, sendSupport } from '@/server/support';

export const POST = endpoint({ send: sendSupport, read: readSupport });
