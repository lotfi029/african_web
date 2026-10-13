import { beforeEach, describe, expect, it } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { DeferBlockBehavior, DeferBlockState } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { HomeComponent } from './home.component';
import type { HomePayload } from '../../core/api-types.public';

const PAYLOAD = {
  settings: { id: '1', heroTitle: 'T', tagline: 'L', introEmbedUrl: null },
  stats: [],
  aboutItems: { goal: [], mission: [], value: [], feature: [] },
  news: [],
  products: [],
  partners: [],
  partnersMeta: { total: 0, style: 'logos' },
  channels: [],
  languages: [],
  library: { counts: { audio: 0, video: 0, podcast: 0, image: 0 }, latest: [] },
  governance: { documents: { total: 0 } },
  features: { donations: false },
  beneficiaries: { latest: [] },
} as unknown as HomePayload;

const SECTIONS = ['stats', 'library', 'news', 'beneficiaries', 'products', 'about', 'features', 'partners', 'contact'];

async function render() {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { data: of({ home: PAYLOAD }), snapshot: { fragment: null } } }],
    deferBlockBehavior: DeferBlockBehavior.Manual,
  });
  const fixture = TestBed.createComponent(HomeComponent);
  fixture.detectChanges();
  return fixture;
}

// Perf pass 1.1: the sections below the fold are @defer blocks.
describe('HomeComponent deferred sections', () => {
  // jsdom has no matchMedia; "reduced motion" makes the reveal/count-up
  // directives in the sections stand down.
  beforeEach(() => {
    window.matchMedia ??= ((query: string) => ({ matches: true, media: query })) as unknown as typeof window.matchMedia;
  });

  it('keeps every section id outside its @defer block, so a #fragment always has a target', async () => {
    const fixture = await render();
    const el: HTMLElement = fixture.nativeElement;
    for (const id of SECTIONS) {
      const anchor = el.querySelector(`#${id}`);
      expect(anchor, id).not.toBeNull();
      expect(anchor!.classList.contains('defer-anchor')).toBe(true);
      // Not rendered yet: the placeholder holds the section's place.
      expect(anchor!.querySelector('.defer-ph'), id).not.toBeNull();
    }
    expect(el.querySelector('app-home-hero')).not.toBeNull();
    expect(el.querySelector('app-home-language-strip')).not.toBeNull();
  });

  it('renders each section inside its anchor once its block completes, with the id only on the anchor', async () => {
    const fixture = await render();
    const blocks = await fixture.getDeferBlocks();
    expect(blocks).toHaveLength(SECTIONS.length);
    for (const block of blocks) await block.render(DeferBlockState.Complete);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('#about app-home-about')).not.toBeNull();
    expect(el.querySelector('#contact app-home-contact')).not.toBeNull();
    expect(el.querySelectorAll('.defer-ph')).toHaveLength(0);
    for (const id of SECTIONS) expect(el.querySelectorAll(`#${id}`), id).toHaveLength(1);
  });
});
