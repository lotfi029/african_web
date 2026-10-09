import { describe, expect, it, vi } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, of, throwError } from 'rxjs';
import { resolveBodyHub } from './body-hub.resolver';
import type { ApiService } from '../../core/api.service';
import type { BodyHubResponse } from '../../core/api-types.public';

// Doc 52 §1.4: a 404 is "not found" (the page answers 404); any other
// failure is an error (the page keeps a 200).
describe('resolveBodyHub', () => {
  const hub = { body: { slug: 'assembly' } } as BodyHubResponse;
  const apiReturning = (result: unknown) => ({ get: vi.fn(() => result) }) as unknown as ApiService & { get: ReturnType<typeof vi.fn> };

  it('resolves the hub from GET /governance/bodies/:slug, with no preview parameter', async () => {
    const api = apiReturning(of(hub));
    expect(await firstValueFrom(resolveBodyHub(api, 'assembly'))).toEqual({ hub });
    expect(api.get).toHaveBeenCalledWith('/governance/bodies/assembly');
  });

  it('maps a 404 (unknown or unpublished body) to notFound', async () => {
    const api = apiReturning(throwError(() => new HttpErrorResponse({ status: 404 })));
    expect(await firstValueFrom(resolveBodyHub(api, 'assembly'))).toEqual({ notFound: true });
  });

  it('maps a 500 or a network failure to error, not notFound', async () => {
    for (const status of [500, 0]) {
      const api = apiReturning(throwError(() => new HttpErrorResponse({ status })));
      expect(await firstValueFrom(resolveBodyHub(api, 'assembly'))).toEqual({ error: true });
    }
  });
});
