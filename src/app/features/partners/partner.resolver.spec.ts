import { describe, expect, it, vi } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom, of, throwError } from 'rxjs';
import { resolvePartner } from './partner.resolver';
import type { ApiService } from '../../core/api.service';
import type { PartnerDetail } from '../../core/api-types.public';

// Doc 52 §3.2: a 404 is "not found" (the page answers 404); any other failure is an error (200).
describe('resolvePartner', () => {
  const partner = { slug: 'acme', name: 'Acme' } as PartnerDetail;
  const apiReturning = (result: unknown) => ({ get: vi.fn(() => result) }) as unknown as ApiService & { get: ReturnType<typeof vi.fn> };

  it('resolves the partner', async () => {
    const api = apiReturning(of(partner));
    expect(await firstValueFrom(resolvePartner(api, 'acme', null))).toEqual({ partner });
    expect(api.get).toHaveBeenCalledWith('/partners/acme', { preview: undefined });
  });

  it('forwards ?preview=', async () => {
    const api = apiReturning(of(partner));
    await firstValueFrom(resolvePartner(api, 'acme', 'tok'));
    expect(api.get).toHaveBeenCalledWith('/partners/acme', { preview: 'tok' });
  });

  it('maps a 404 to notFound', async () => {
    const api = apiReturning(throwError(() => new HttpErrorResponse({ status: 404 })));
    expect(await firstValueFrom(resolvePartner(api, 'nope', null))).toEqual({ notFound: true });
  });

  it('maps a 500 or a network failure to error', async () => {
    for (const status of [500, 0]) {
      const api = apiReturning(throwError(() => new HttpErrorResponse({ status })));
      expect(await firstValueFrom(resolvePartner(api, 'acme', null))).toEqual({ error: true });
    }
  });
});
