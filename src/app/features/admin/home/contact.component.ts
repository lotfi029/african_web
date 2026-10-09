import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LocaleService } from '../../../core/locale.service';
import { AdminApiService } from '../../../core/admin-api.service';
import { DEFAULT_CHANNEL_ICON, channelIcon, isLatinChannel, legacyChannelHref } from '../../../core/channel';
import type { AdminChannel, PagedResult } from '../../../core/api-types.admin';
import type { Channel, ChannelType } from '../../../core/api-types.public';
import { isChannelIconKey, type ChannelIconKey } from '../../../shared/ui/icon/icon.data';
import { ChannelIconComponent } from '../../../shared/ui/channel-icon/channel-icon.component';
import { CollectionTableComponent } from '../kernel/collection-table.component';
import { InlineEditorComponent } from '../kernel/inline-editor.component';
import { IconPickerComponent, suggestIconFromUrl } from '../kernel/icon-picker.component';
import type { ColumnDef, FieldDef, ValidationResult } from '../kernel/collection-config';
import { publicPageHref } from '../kernel/public-page-link';

const CHANNEL_TYPES: ChannelType[] = ['phone', 'whatsapp', 'email', 'address', 'hours', 'social'];

const EMPTY: Partial<AdminChannel> = { type: 'social', labelAr: '', labelEn: '', value: '', url: '', icon: null, isPublished: true };

/** The API's rules (african_api channel-icons.ts, doc 49 §4.3), checked before saving. */
const PHONE_RE = /^\+?[0-9 ()-]{6,30}$/;
const INTERNATIONAL_RE = /^(\+|00)[1-9]/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ChannelRuleMessages {
  chPhone: string;
  chWhatsapp: string;
  chEmail: string;
  chUrl: string;
}

export function validateChannel(d: Record<string, unknown>, m: ChannelRuleMessages): ValidationResult {
  const value = String(d['value'] ?? '').trim();
  const url = String(d['url'] ?? '').trim();
  switch (d['type'] as ChannelType) {
    case 'phone':
      return PHONE_RE.test(value) ? null : { field: 'value', message: m.chPhone };
    case 'whatsapp':
      return PHONE_RE.test(value) && INTERNATIONAL_RE.test(value.replace(/[\s()-]/g, '')) ? null : { field: 'value', message: m.chWhatsapp };
    case 'email':
      return EMAIL_RE.test(value) ? null : { field: 'value', message: m.chEmail };
    case 'social': {
      let ok = false;
      try {
        // http:// is upgraded by the API; anything else is refused there.
        ok = /^https?:$/.test(new URL(url).protocol);
      } catch {
        ok = false;
      }
      return ok ? null : { field: 'url', message: m.chUrl };
    }
    default:
      return null;
  }
}

/**
 * Doc 50 §5.2: the contact channels, after ta3lom's contact-channels admin.
 * The type drives the form (the value's label, placeholder and direction; a
 * link only for social accounts; a textarea for an address or hours) and the
 * default icon; the icon picker suggests one from a social link's host; a
 * strip shows the footer as it will look with the channel being edited.
 */
@Component({
  selector: 'app-admin-contact',
  imports: [CollectionTableComponent, InlineEditorComponent, IconPickerComponent, ChannelIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="adm-h">
      <div>
        <span class="where">{{ dict().admin.sectionOf }} · #contact</span>
        <h1>{{ dict().admin.menu.contact }}</h1>
      </div>
      <div class="row">
        <button type="button" class="btn btn-primary sm" (click)="add()">+ {{ dict().admin.add }}</button>
        <a class="btn btn-ghost sm" [href]="publicHref()" target="_blank" rel="noopener">{{ dict().admin.open }} →</a>
      </div>
    </div>
    <app-inline-editor
      collection="channels"
      [fields]="fields()"
      [draftInput]="editing()"
      [isNew]="isNew()"
      [validate]="validate"
      [transform]="transform"
      (draftChange)="onDraft($event)"
      (saved)="onSaved()"
      (cancelled)="editing.set(null)"
    >
      <div adm-editor-extra class="field full ch-extra">
        <span class="lbl" id="ch-icon-l">{{ dict().admin.fIcon }}</span>
        <app-icon-picker [value]="pickedIcon()" [label]="dict().admin.fIcon" (valueChange)="pickIcon($event)" />
        @if (suggested()) {
          <span class="hint" role="status">{{ dict().admin.iconSuggested }}</span>
        }
        <div class="ch-preview" [attr.aria-label]="dict().admin.footerPreview">
          <span class="lbl">{{ dict().admin.footerPreview }}</span>
          <span class="hint">{{ dict().admin.footerPreviewP }}</span>
          <div class="ch-foot">
            @for (c of preview().contacts; track c.id) {
              <span class="ch-row" [class.editing]="c.id === editingId()" [attr.dir]="latin(c) ? 'ltr' : null"><app-channel-icon [name]="iconOf(c)" />{{ c.value || c.label }}</span>
            }
            @if (preview().social.length) {
              <span class="ch-soc">
                @for (c of preview().social; track c.id) {
                  <span class="ch-s" [class.editing]="c.id === editingId()" [attr.title]="c.label"><app-channel-icon [name]="iconOf(c)" /></span>
                }
              </span>
            }
          </div>
        </div>
      </div>
    </app-inline-editor>
    <div class="panel">
      <app-collection-table collection="channels" [rows]="rows()" [total]="total()" [columns]="columns()" [publishable]="true" [sortable]="true" (edit)="onEdit($event)" (changed)="load()" />
    </div>
  `,
  styles: `
    .ch-extra {
      display: grid;
      gap: 10px;
    }
    .ch-preview {
      display: grid;
      gap: 6px;
      margin-top: 8px;
    }
    .ch-foot {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px 20px;
      padding: 16px 18px;
      border-radius: var(--r);
      background: var(--teal-900, #1b2b2b);
      color: #9fb0ad;
      font-size: 0.92rem;
    }
    .ch-row {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    .ch-row app-channel-icon,
    .ch-s app-channel-icon {
      width: 18px;
      height: 18px;
    }
    .ch-soc {
      display: inline-flex;
      gap: 6px;
    }
    .ch-s {
      display: grid;
      place-items: center;
      width: 34px;
      height: 34px;
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: var(--r);
    }
    .editing {
      color: #fff;
      outline: 1px dashed rgba(255, 255, 255, 0.6);
      outline-offset: 3px;
      border-radius: 4px;
    }
  `,
})
export class AdminContactComponent {
  private readonly localeSvc = inject(LocaleService);
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly editor = viewChild(InlineEditorComponent);

  readonly dict = this.localeSvc.dict;
  readonly publicHref = computed(() => publicPageHref(this.localeSvc.locale(), '#contact'));
  readonly rows = signal<AdminChannel[]>([]);
  readonly total = signal<number | undefined>(undefined);
  readonly editing = signal<Record<string, unknown> | null>(null);
  readonly isNew = signal(false);

  /** The editor's live draft. */
  readonly live = signal<Record<string, unknown>>({});
  /** True once the admin chose an icon themselves — a suggestion never overrides it. */
  private readonly userPicked = signal(false);
  readonly suggested = signal(false);

  readonly liveType = computed(() => (this.live()['type'] as ChannelType) ?? 'social');
  readonly pickedIcon = computed(() => {
    const icon = this.live()['icon'];
    return isChannelIconKey(icon) ? icon : null;
  });
  readonly editingId = computed(() => (this.live()['id'] as string | undefined) ?? '__new__');

  readonly latin = isLatinChannel;
  readonly iconOf = channelIcon;

  readonly columns = computed<ColumnDef<AdminChannel>[]>(() => {
    const a = this.dict().admin;
    const chanTypes = this.dict().chanTypes as Record<string, string>;
    return [
      { label: a.fKind, value: (r) => chanTypes[r.type] ?? r.type, channelIcon: (r) => channelIcon({ type: r.type as ChannelType, icon: r.icon ?? undefined }) },
      { label: a.fLabel, value: (r) => r.labelAr, isPrimary: true },
      { label: a.fValue, value: (r) => r.value ?? '—', mono: true },
    ];
  });

  readonly fields = computed<FieldDef[]>(() => {
    const a = this.dict().admin;
    const chanTypes = this.dict().chanTypes as Record<ChannelType, string>;
    const type = this.liveType();
    const value: FieldDef = {
      phone: { name: 'value', label: a.valPhone, kind: 'text', dir: 'ltr', placeholder: '+966 5X XXX XXXX', required: true, full: true, maxLength: 255 } as FieldDef,
      whatsapp: { name: 'value', label: a.valWhatsapp, kind: 'text', dir: 'ltr', placeholder: '+966 5X XXX XXXX', required: true, full: true, maxLength: 255 } as FieldDef,
      email: { name: 'value', label: a.valEmail, kind: 'text', dir: 'ltr', placeholder: 'info@example.org', required: true, full: true, maxLength: 255 } as FieldDef,
      social: { name: 'value', label: a.valSocial, kind: 'text', placeholder: '@account', full: true, maxLength: 255 } as FieldDef,
      address: { name: 'value', label: a.valAddress, kind: 'textarea', required: true, full: true, maxLength: 255 } as FieldDef,
      hours: { name: 'value', label: a.valHours, kind: 'textarea', required: true, full: true, maxLength: 255 } as FieldDef,
    }[type];
    return [
      { name: 'type', label: a.fKind, kind: 'select', required: true, options: CHANNEL_TYPES.map((t) => ({ value: t, label: chanTypes[t] })) },
      { name: 'labelAr', label: a.fLabelAr, kind: 'text', required: true, maxLength: 120 },
      { name: 'labelEn', label: a.fLabelEn, kind: 'text', dir: 'ltr', maxLength: 120 },
      value,
      ...(type === 'social' ? [{ name: 'url', label: a.urlSocial, kind: 'text', dir: 'ltr', placeholder: 'https://…', required: true, full: true, maxLength: 255 } as FieldDef] : []),
      { name: 'icon', label: a.fIcon, kind: 'hidden' },
      { name: 'isPublished', label: a.pub, kind: 'checkbox' },
    ];
  });

  readonly validate = (d: Record<string, unknown>): ValidationResult => validateChannel(d, this.dict().admin);

  /** No link for anything but a social account (the API builds the others and refuses one on an address/hours row). */
  readonly transform = (body: Record<string, unknown>): Record<string, unknown> => (body['type'] === 'social' ? body : { ...body, url: null });

  /** The footer as it will look: the published channels, with the draft in place of (or added to) its row. */
  readonly preview = computed(() => {
    const d = this.live();
    const id = this.editingId();
    const draft: Channel = {
      id,
      type: (d['type'] as ChannelType) ?? 'social',
      label: String(d['labelAr'] ?? ''),
      value: (d['value'] as string) || null,
      url: (d['url'] as string) || null,
      icon: (d['icon'] as string) || undefined,
      iconAssetId: null,
      sortOrder: Number(d['sortOrder'] ?? 999),
    };
    const published: Channel[] = this.rows()
      .filter((r) => r.isPublished && r.id !== id)
      .map((r) => ({ id: r.id, type: r.type as ChannelType, label: r.labelAr, value: r.value, url: r.url, icon: r.icon ?? undefined, iconAssetId: null, sortOrder: r.sortOrder }));
    const all = this.editing() ? [...published, draft] : published;
    all.sort((x, y) => x.sortOrder - y.sortOrder);
    return {
      contacts: all.filter((c) => c.type !== 'social'),
      social: all.filter((c) => c.type === 'social' && !!legacyChannelHref(c)),
    };
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.api
      .list<PagedResult<AdminChannel>>('channels', { limit: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.rows.set(res.data);
        this.total.set(res.total);
      });
  }

  /**
   * Every edit: a new type brings its default icon, and a social link whose
   * host we know suggests its network — unless the admin picked one.
   */
  onDraft(d: Record<string, unknown>): void {
    const prev = this.live();
    this.live.set(d);
    if (this.userPicked()) return;
    const type = d['type'] as ChannelType;
    if (type === 'social') {
      const hint = suggestIconFromUrl(d['url'] as string);
      if (hint && hint !== d['icon'] && d['url'] !== prev['url']) {
        this.suggested.set(true);
        this.setIcon(hint);
        return;
      }
    }
    if (type && type !== prev['type'] && prev['type'] !== undefined && !this.suggested()) {
      this.setIcon(DEFAULT_CHANNEL_ICON[type]);
    }
  }

  pickIcon(icon: ChannelIconKey | null): void {
    this.userPicked.set(true);
    this.suggested.set(false);
    this.setIcon(icon);
  }

  private setIcon(icon: ChannelIconKey | null): void {
    this.editor()?.set('icon', icon);
  }

  add(): void {
    this.reset();
    this.isNew.set(true);
    this.editing.set({ ...EMPTY, icon: DEFAULT_CHANNEL_ICON.social });
  }

  onEdit(row: AdminChannel): void {
    this.reset();
    this.isNew.set(false);
    // A row that predates icons opens with its type's default shown, not "none".
    this.editing.set({ ...row, icon: row.icon ?? null });
    this.userPicked.set(!!row.icon);
  }

  onSaved(): void {
    this.editing.set(null);
    this.load();
  }

  private reset(): void {
    this.userPicked.set(false);
    this.suggested.set(false);
    this.live.set({});
  }
}
