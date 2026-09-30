import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Channel } from '../../../core/api-types.public';

// A2 (docs/39 §3 item 15, revised and promoted to P1 — a bug, not polish):
// `Channel.label` is free text set from the dashboard, and the live labels
// are Arabic ("فيسبوك", "يوتيوب", "إنستغرام"...) — matching only English
// label regexes meant every icon but "X (تويتر)" rendered as the generic
// link mark the moment the association filled in its social URLs. The
// URL's host doesn't depend on which language the label was typed in, so
// it's checked first; `LABEL_PATTERNS` stays as the fallback for a channel
// with no URL yet, or a host this list doesn't recognise.
const HOST_PATTERNS: ReadonlyArray<readonly [readonly string[], string]> = [
  [['facebook.com', 'fb.com'], 'facebook'],
  [['youtube.com', 'youtu.be'], 'youtube'],
  [['instagram.com'], 'instagram'],
  [['tiktok.com'], 'tiktok'],
  [['x.com', 'twitter.com'], 'twitter'],
  [['t.me'], 'telegram'],
  [['wa.me', 'whatsapp.com'], 'whatsapp'],
  [['linkedin.com'], 'linkedin'],
  [['snapchat.com'], 'snapchat'],
];

const LABEL_PATTERNS: ReadonlyArray<readonly [RegExp, string]> = [
  [/facebook/i, 'facebook'],
  [/twitter|(^|\W)x(\W|$)/i, 'twitter'],
  [/instagram/i, 'instagram'],
  [/you\s*tube/i, 'youtube'],
  [/whats\s*app/i, 'whatsapp'],
  [/linked\s*in/i, 'linkedin'],
  [/telegram/i, 'telegram'],
  [/tik\s*tok/i, 'tiktok'],
  [/snap\s*chat/i, 'snapchat'],
];

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/** Exported for `footer.component.spec.ts` — a pure function, no DI needed. */
export function socialIconFor(label: string, url: string | null | undefined): string {
  if (url) {
    try {
      const host = new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
      for (const [domains, icon] of HOST_PATTERNS) {
        if (domains.some((d) => hostMatches(host, d))) return icon;
      }
    } catch {
      // Not a parseable absolute URL (e.g. a bare handle typed into the
      // field by mistake) -- fall through to the label match below.
    }
  }
  return LABEL_PATTERNS.find(([re]) => re.test(label))?.[1] ?? 'link';
}

/**
 * The social accounts as a row of icon links (footer; doc 46 F2 contact
 * page). Only channels with a URL show; each opens in a new tab and is named
 * by its label. `round` gives the contact page's 44px circles.
 */
@Component({
  selector: 'app-social-links',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (linked().length) {
      <div class="soc" [class.dark]="dark()" [class.round]="round()">
        @for (c of linked(); track c.id) {
          <a [href]="c.url" target="_blank" rel="noopener noreferrer" [attr.aria-label]="c.label">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        @switch (socialIcon(c)) {
          @case ('facebook') {
            <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
          }
          @case ('twitter') {
            <path d="M4 4l16 16M20 4L4 20" />
          }
          @case ('instagram') {
            <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
            <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
            <line x1="17.5" y1="6.5" x2="17.5" y2="6.5" />
          }
          @case ('youtube') {
            <path
              d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.25 29 29 0 0 0-.46-5.33z"
            />
            <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" />
          }
          @case ('whatsapp') {
            <path
              d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"
            />
          }
          @case ('linkedin') {
            <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
            <rect x="2" y="9" width="4" height="12" />
            <circle cx="4" cy="4" r="2" />
          }
          @case ('telegram') {
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
          }
          @case ('tiktok') {
            <path d="M9 18V5l12-2v13" />
            <circle cx="6" cy="18" r="3" />
            <circle cx="18" cy="16" r="3" />
          }
          @case ('snapchat') {
            <path
              d="M12 3c-3.4 0-6 2.7-6 6.3v3c-.7.8-1.7 1.4-2.7 1.7.8.9 1.9 1.4 3 1.6.2 1 1.1 1.8 2.2 2h7c1.1-.2 2-1 2.2-2 1.1-.2 2.2-.7 3-1.6-1-.3-2-.9-2.7-1.7v-3c0-3.6-2.6-6.3-6-6.3z"
            />
            <line x1="9.5" y1="10" x2="9.5" y2="10" />
            <line x1="14.5" y1="10" x2="14.5" y2="10" />
          }
          @default {
            <path d="M15 7h3a5 5 0 0 1 5 5 5 5 0 0 1-5 5h-3m-6 0H6a5 5 0 0 1-5-5 5 5 0 0 1 5-5h3" />
            <line x1="8" y1="12" x2="16" y2="12" />
          }
        }
      </svg>
          </a>
        }
      </div>
    }
  `,
})
export class SocialLinksComponent {
  readonly channels = input.required<Channel[]>();
  readonly dark = input(false);
  readonly round = input(false);

  readonly linked = computed(() => this.channels().filter((c) => c.type === 'social' && !!c.url));

  socialIcon(channel: Channel): string {
    return socialIconFor(channel.label, channel.url);
  }
}
