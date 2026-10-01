import { describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { FooterComponent, dedupeChannels } from './footer.component';
import type { Channel, HomePayload } from '../../core/api-types.public';

// Doc 50 §5.3: the footer draws each channel from its own `icon` and
// `href` (the API's) — socialIconFor's URL/label guessing is gone.
describe('FooterComponent channels', () => {
  const channels: Channel[] = [
    { id: '1', type: 'phone', label: 'الهاتف', value: '0561680733', url: null, iconAssetId: null, sortOrder: 1, icon: 'phone', href: 'tel:+966561680733' },
    { id: '2', type: 'whatsapp', label: 'واتساب', value: '+966561680733', url: null, iconAssetId: null, sortOrder: 2, icon: 'whatsapp', href: 'https://wa.me/966561680733' },
    { id: '3', type: 'address', label: 'العنوان', value: 'الرياض', url: null, iconAssetId: null, sortOrder: 3, icon: 'address', href: null },
    { id: '4', type: 'social', label: 'إنستغرام', value: '@homeafrican', url: 'https://instagram.com/homeafrican', iconAssetId: null, sortOrder: 4, icon: 'instagram', href: 'https://instagram.com/homeafrican' },
    { id: '5', type: 'social', label: 'حساب بلا رابط', value: null, url: null, iconAssetId: null, sortOrder: 5, icon: 'x', href: null },
  ];

  function render(): HTMLElement {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { data: of({ home: { channels, settings: {} } as unknown as HomePayload }) } }],
    });
    const fixture = TestBed.createComponent(FooterComponent);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('links phone and WhatsApp by the API href, icon + ltr text; external links open safely', () => {
    const el = render();
    const [tel, wa] = Array.from(el.querySelectorAll('a.foot-ch')) as HTMLAnchorElement[];
    expect(tel.getAttribute('href')).toBe('tel:+966561680733');
    expect(tel.getAttribute('dir')).toBe('ltr');
    expect(tel.getAttribute('target')).toBeNull();
    expect(tel.querySelector('app-channel-icon svg')).not.toBeNull();
    expect(wa.getAttribute('target')).toBe('_blank');
    expect(wa.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('shows an address as text, not a link', () => {
    const el = render();
    expect(el.querySelector('span.foot-ch')?.textContent).toContain('الرياض');
    expect(el.querySelector('span.foot-ch')?.getAttribute('dir')).toBeNull();
  });

  it('renders social channels as icon-only links named by their label, skipping ones without href', () => {
    const links = Array.from(render().querySelectorAll('.soc a'));
    expect(links.length).toBe(1);
    expect(links[0].getAttribute('aria-label')).toBe('إنستغرام');
    expect(links[0].getAttribute('href')).toBe('https://instagram.com/homeafrican');
    expect(links[0].getAttribute('rel')).toBe('noopener noreferrer');
    expect(links[0].textContent?.trim()).toBe('');
  });
});

describe('dedupeChannels', () => {
  const ch = (id: string, type: Channel['type'], value: string): Channel =>
    ({ id, type, label: type, value, url: null, iconAssetId: null, sortOrder: Number(id) });

  it('keeps one of each type + value, ignoring spaces', () => {
    const out = dedupeChannels([ch('1', 'phone', '0561680733'), ch('2', 'phone', '056 168 0733'), ch('3', 'whatsapp', '0561680733')]);
    expect(out.map((c) => c.id)).toEqual(['1', '3']);
  });
});
