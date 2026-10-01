import type { Channel, ChannelType } from './api-types.public';
import { isChannelIconKey, type ChannelIconKey } from '../shared/ui/icon/icon.data';

/**
 * Doc 50 §5.3: how a contact channel is drawn and linked. The API (doc 49
 * C) sends both `icon` and `href`; these fall back only for an older API
 * that sends neither, so nothing breaks across the deploy.
 */

/** The API's own per-type default (african_api channel-icons.ts DEFAULT_ICONS). */
export const DEFAULT_CHANNEL_ICON: Record<ChannelType, ChannelIconKey> = {
  phone: 'phone',
  whatsapp: 'whatsapp',
  email: 'email',
  address: 'address',
  hours: 'hours',
  social: 'website',
};

export function channelIcon(c: Pick<Channel, 'type' | 'icon'>): ChannelIconKey {
  return isChannelIconKey(c.icon) ? c.icon : DEFAULT_CHANNEL_ICON[c.type];
}

/** The pre-doc-49 link, built here: the stored URL, else tel:/wa.me/mailto: from the value. */
export function legacyChannelHref(c: Pick<Channel, 'type' | 'value' | 'url'>): string | null {
  if (c.url) return c.url;
  const v = (c.value ?? '').trim();
  if (!v) return null;
  const digits = v.replace(/[^\d+]/g, '');
  if (c.type === 'phone') return `tel:${digits}`;
  if (c.type === 'whatsapp') return `https://wa.me/${digits.replace(/^\+/, '').replace(/^0/, '966')}`;
  if (c.type === 'email') return `mailto:${v}`;
  return null;
}

/** The API's `href` (null = not a link); the legacy builder only when the field is absent. */
export function channelLink(c: Pick<Channel, 'type' | 'value' | 'url' | 'href'>): string | null {
  if (c.href !== undefined) return c.href;
  return c.type === 'address' || c.type === 'hours' ? null : legacyChannelHref(c);
}

/** Opens in a new tab (WhatsApp and social links), unlike tel:/mailto:. */
export function isExternalLink(href: string | null): boolean {
  return !!href && /^https?:\/\//i.test(href);
}

/** Numbers and addresses are Latin text — shown `dir="ltr"` inside Arabic. */
export function isLatinChannel(c: Pick<Channel, 'type'>): boolean {
  return c.type === 'phone' || c.type === 'whatsapp' || c.type === 'email';
}
