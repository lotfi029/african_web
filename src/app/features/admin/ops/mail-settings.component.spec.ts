import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AdminMailSettingsComponent } from './mail-settings.component';
import { AdminApiService } from '../../../core/admin-api.service';
import type { AdminMailSettings } from '../../../core/api-types.admin';

// C5 (docs/39 P2 item 13): this form uses plain [(ngModel)]-bound class
// fields, not signals -- dirty is a signal recomputed by checkDirty(),
// which the template wires to (input)/(change) on the <form> itself.
// These call checkDirty() directly, the same thing a real keystroke would
// trigger once it bubbles.
function mailSettings(overrides: Partial<AdminMailSettings> = {}): AdminMailSettings {
  return {
    isEnabled: false,
    driver: 'log',
    host: null,
    port: null,
    encryption: 'starttls',
    username: null,
    passwordIsSet: false,
    fromNameAr: null,
    fromNameEn: null,
    fromEmail: null,
    replyTo: null,
    notifyEmail: null,
    lastTestAt: null,
    lastTestOk: null,
    lastTestError: null,
    ...overrides,
  } as AdminMailSettings;
}

describe('AdminMailSettingsComponent', () => {
  function setup(raw: { get?: unknown; put?: unknown } = {}) {
    const api = {
      raw: vi.fn((method: string) => (method === 'get' ? (raw.get ?? of(mailSettings())) : (raw.put ?? of(mailSettings())))),
    } as unknown as AdminApiService;
    TestBed.configureTestingModule({ providers: [{ provide: AdminApiService, useValue: api }] });
    const fixture = TestBed.createComponent(AdminMailSettingsComponent);
    fixture.detectChanges();
    return { fixture, api };
  }

  it('is not dirty right after loading', () => {
    const { fixture } = setup();
    expect(fixture.componentInstance.dirty()).toBe(false);
  });

  it('becomes dirty once a field changes and checkDirty() runs', () => {
    const { fixture } = setup();
    fixture.componentInstance.fromEmail = 'new@example.com';
    fixture.componentInstance.checkDirty();
    expect(fixture.componentInstance.dirty()).toBe(true);
  });

  it('is not dirty again if the field is edited back to its original value', () => {
    const { fixture } = setup({ get: of(mailSettings({ fromEmail: 'old@example.com' })) });
    fixture.componentInstance.fromEmail = 'new@example.com';
    fixture.componentInstance.checkDirty();
    fixture.componentInstance.fromEmail = 'old@example.com';
    fixture.componentInstance.checkDirty();
    expect(fixture.componentInstance.dirty()).toBe(false);
  });

  it('revert() re-fetches and clears the dirty state', () => {
    const { fixture, api } = setup();
    fixture.componentInstance.fromEmail = 'new@example.com';
    fixture.componentInstance.checkDirty();

    fixture.componentInstance.revert();

    expect(api.raw).toHaveBeenCalledWith('get', '/mail/settings');
    expect(fixture.componentInstance.dirty()).toBe(false);
  });

  it('a successful save clears the password field, the dirty state, and re-loads', () => {
    const { fixture } = setup({ put: of(mailSettings()) });
    fixture.componentInstance.password = 'new-secret';
    fixture.componentInstance.checkDirty();

    fixture.componentInstance.save();

    expect(fixture.componentInstance.password).toBe('');
    expect(fixture.componentInstance.dirty()).toBe(false);
  });

  it('a 400 with issues populates fieldErrors from the response path', () => {
    const error = { error: { issues: [{ path: ['port'] }, { path: ['fromEmail'] }] }, uiMessage: 'خطأ' };
    const { fixture } = setup({ put: throwError(() => error) });

    fixture.componentInstance.save();

    expect(fixture.componentInstance.fieldErrors().has('port')).toBe(true);
    expect(fixture.componentInstance.fieldErrors().has('fromEmail')).toBe(true);
  });

  it('revert() also clears any field errors from a previous failed save', () => {
    const error = { error: { issues: [{ path: ['port'] }] }, uiMessage: 'خطأ' };
    const { fixture } = setup({ put: throwError(() => error) });
    fixture.componentInstance.save();
    expect(fixture.componentInstance.fieldErrors().has('port')).toBe(true);

    fixture.componentInstance.revert();

    expect(fixture.componentInstance.fieldErrors().size).toBe(0);
  });

  it('ignores a second save() call while the first is still in flight', () => {
    const put = vi.fn().mockReturnValue(of(mailSettings()));
    const api = { raw: vi.fn((method: string) => (method === 'get' ? of(mailSettings()) : put())) } as unknown as AdminApiService;
    TestBed.configureTestingModule({ providers: [{ provide: AdminApiService, useValue: api }] });
    const fixture = TestBed.createComponent(AdminMailSettingsComponent);
    fixture.detectChanges();

    fixture.componentInstance.submitting.set(true);
    fixture.componentInstance.save();

    expect(put).not.toHaveBeenCalled();
  });
});
