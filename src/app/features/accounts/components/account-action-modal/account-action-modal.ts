import {
  Component,
  computed,
  effect,
  HostListener,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { AccountsService } from '../../services/accounts.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import type {
  AccountProfile,
  UnlinkedPlayer,
} from '../../../../shared/models/account.model';

export type AccountModalMode =
  | 'create-staff'
  | 'activate-player'
  | 'edit-roles'
  | 'edit-email'
  | 'reset-password'
  | 'delete-account';

export interface AccountModalState {
  mode: AccountModalMode;
  profile?: AccountProfile;
  player?: UnlinkedPlayer;
}

export interface AccountModalSavedEvent {
  mode: AccountModalMode;
  profileKey: number;
  selfAffected: boolean;
  message: string;
}

function passwordsMatchValidator(group: AbstractControl): ValidationErrors | null {
  const pwd = group.get('password')?.value as string | undefined;
  const confirm = group.get('confirmPassword')?.value as string | undefined;
  if (!pwd || !confirm) return null;
  return pwd === confirm ? null : { passwordMismatch: true };
}

@Component({
  selector: 'app-account-action-modal',
  imports: [ReactiveFormsModule, AppIcon],
  templateUrl: './account-action-modal.html',
  styleUrl: './account-action-modal.css',
})
export class AccountActionModal {
  private readonly fb = inject(FormBuilder);
  private readonly accountsService = inject(AccountsService);

  readonly state = input.required<AccountModalState>();
  readonly currentProfileKey = input<number | null>(null);
  readonly adminCount = input<number>(0);

  readonly saved = output<AccountModalSavedEvent>();
  readonly closed = output<void>();

  readonly isSubmitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly showPassword = signal(false);
  readonly selectedRoles = signal<string[]>([]);
  readonly selfConfirmChecked = signal(false);

  readonly isSelfTarget = computed(() => {
    const profile = this.state().profile;
    const current = this.currentProfileKey();
    return Boolean(profile && current !== null && profile.profileKey === current);
  });

  readonly isLastAdminTarget = computed(() => {
    const profile = this.state().profile;
    if (!profile) return false;
    return profile.roles.includes('ADMIN') && this.adminCount() <= 1;
  });

  readonly availableRoles = computed<Array<{ name: string; label: string; desc: string }>>(() => {
    const st = this.state();
    const isLinkedPlayer =
      st.mode === 'activate-player' ||
      (st.mode === 'edit-roles' && st.profile?.playerKey != null);

    const base = [
      {
        name: 'ADMIN',
        label: 'Administrador',
        desc: 'Control total del sistema y gestión de cuentas.',
      },
      {
        name: 'STAFF',
        label: 'Staff',
        desc: 'Gestión deportiva y lectura en finanzas/categorías.',
      },
    ];

    if (isLinkedPlayer) {
      base.push({
        name: 'PLAYER',
        label: 'Jugador',
        desc: 'Acceso a su propio perfil, cuenta y torneos.',
      });
    }
    return base;
  });

  readonly removingOwnAdmin = computed(() => {
    const st = this.state();
    return (
      st.mode === 'edit-roles' &&
      this.isSelfTarget() &&
      Boolean(st.profile?.roles.includes('ADMIN')) &&
      !this.selectedRoles().includes('ADMIN')
    );
  });

  readonly shortDocumentPasswordWarning = computed<boolean>(() => {
    const st = this.state();
    if (st.mode !== 'activate-player') return false;
    const pwd = this.buildDefaultPlayerPassword(st.player);
    return pwd.length > 0 && pwd.length < 8;
  });

  readonly modalTitle = computed(() => {
    switch (this.state().mode) {
      case 'create-staff':
        return 'Nueva cuenta de Administrador o Staff';
      case 'activate-player':
        return 'Activar cuenta de jugador';
      case 'edit-roles':
        return 'Gestionar roles de la cuenta';
      case 'edit-email':
        return 'Cambiar correo de acceso';
      case 'reset-password':
        return 'Resetear contraseña';
      case 'delete-account':
        return 'Eliminar cuenta de acceso';
    }
  });

  readonly credentialsForm = this.fb.group(
    {
      email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
      password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: passwordsMatchValidator },
  );

  readonly emailForm = this.fb.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
  });

  readonly passwordForm = this.fb.group(
    {
      password: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
      confirmPassword: ['', [Validators.required]],
    },
    { validators: passwordsMatchValidator },
  );

  constructor() {
    effect(() => {
      const st = this.state();
      this.errorMessage.set(null);
      this.isSubmitting.set(false);
      this.showPassword.set(false);
      this.selfConfirmChecked.set(false);

      if (st.mode === 'create-staff') {
        this.credentialsForm.reset({ email: '', password: '', confirmPassword: '' });
        this.selectedRoles.set(['STAFF']);
      } else if (st.mode === 'activate-player') {
        const defaultEmail = st.player?.emails?.[0]?.address ?? '';
        const defaultPassword = this.buildDefaultPlayerPassword(st.player);
        this.credentialsForm.reset({
          email: defaultEmail,
          password: defaultPassword,
          confirmPassword: defaultPassword,
        });
        this.selectedRoles.set(['PLAYER']);
      } else if (st.mode === 'edit-roles') {
        this.selectedRoles.set([...(st.profile?.roles ?? [])]);
      } else if (st.mode === 'edit-email') {
        this.emailForm.reset({ email: st.profile?.email ?? '' });
      } else if (st.mode === 'reset-password') {
        this.passwordForm.reset({ password: '', confirmPassword: '' });
      }
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (!this.isSubmitting()) {
      this.closed.emit();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget && !this.isSubmitting()) {
      this.closed.emit();
    }
  }

  toggleRole(roleName: string): void {
    if (
      roleName === 'ADMIN' &&
      this.state().mode === 'edit-roles' &&
      this.isLastAdminTarget() &&
      this.selectedRoles().includes('ADMIN')
    ) {
      return;
    }

    const current = this.selectedRoles();
    if (current.includes(roleName)) {
      this.selectedRoles.set(current.filter((r) => r !== roleName));
    } else {
      this.selectedRoles.set([...current, roleName]);
    }
  }

  selectPlayerEmail(address: string): void {
    this.credentialsForm.patchValue({ email: address });
  }

  togglePasswordVisibility(): void {
    this.showPassword.update((v) => !v);
  }

  onSelfConfirmChange(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.selfConfirmChecked.set(target.checked);
  }

  private buildDefaultPlayerPassword(player?: UnlinkedPlayer): string {
    const doc = player?.identityDocument;
    if (!doc) return '';
    const type = (doc.type ?? '').trim();
    const num = (doc.docNumber ?? '').trim();
    if (!num) return '';
    return `${type}${num}`;
  }

  private extractError(err: unknown, fallback: string): string {
    const httpErr = err as {
      status?: number;
      error?: { message?: string | string[] };
    };
    const msg = httpErr?.error?.message;
    if (Array.isArray(msg) && msg.length > 0) return msg.join(' · ');
    if (typeof msg === 'string' && msg.trim().length > 0) return msg;
    if (httpErr?.status === 0) {
      return `${fallback} No se pudo conectar con el servidor.`;
    }
    if (httpErr?.status) {
      return `${fallback} (HTTP ${httpErr.status})`;
    }
    return fallback;
  }

  submit(): void {
    const st = this.state();
    this.errorMessage.set(null);

    if (st.mode === 'create-staff') {
      if (this.credentialsForm.invalid) {
        this.credentialsForm.markAllAsTouched();
        return;
      }
      if (this.selectedRoles().length === 0) {
        this.errorMessage.set('Debe seleccionar al menos un rol (ADMIN o STAFF).');
        return;
      }
      this.isSubmitting.set(true);
      const { email, password } = this.credentialsForm.getRawValue();
      this.accountsService
        .createProfile({
          email: email!.trim().toLowerCase(),
          password: password!,
          roleNames: this.selectedRoles(),
        })
        .subscribe({
          next: (created) => {
            this.isSubmitting.set(false);
            this.saved.emit({
              mode: st.mode,
              profileKey: created.profileKey,
              selfAffected: false,
              message: `Cuenta ${created.email} creada con éxito.`,
            });
          },
          error: (err) => {
            this.isSubmitting.set(false);
            this.errorMessage.set(this.extractError(err, 'No se pudo crear la cuenta.'));
          },
        });
      return;
    }

    if (st.mode === 'activate-player' && st.player) {
      if (this.credentialsForm.invalid) {
        this.credentialsForm.markAllAsTouched();
        return;
      }
      if (this.selectedRoles().length === 0) {
        this.errorMessage.set('Debe seleccionar al menos un rol.');
        return;
      }
      this.isSubmitting.set(true);
      const { email, password } = this.credentialsForm.getRawValue();
      this.accountsService
        .createProfile({
          playerKey: st.player.playerKey,
          email: email!.trim().toLowerCase(),
          password: password!,
          roleNames: this.selectedRoles(),
        })
        .subscribe({
          next: (created) => {
            this.isSubmitting.set(false);
            this.saved.emit({
              mode: st.mode,
              profileKey: created.profileKey,
              selfAffected: false,
              message: `Acceso activado para ${created.displayName}.`,
            });
          },
          error: (err) => {
            this.isSubmitting.set(false);
            this.errorMessage.set(
              this.extractError(err, 'No se pudo activar la cuenta del jugador.'),
            );
          },
        });
      return;
    }

    if (st.mode === 'edit-roles' && st.profile) {
      if (this.selectedRoles().length === 0) {
        this.errorMessage.set('La cuenta debe conservar al menos un rol.');
        return;
      }
      if (this.removingOwnAdmin() && !this.selfConfirmChecked()) {
        this.errorMessage.set('Confirme que comprende que perderá permisos de administrador.');
        return;
      }
      this.isSubmitting.set(true);
      const targetKey = st.profile.profileKey;
      this.accountsService
        .updateProfileRoles(targetKey, { roleNames: this.selectedRoles() })
        .subscribe({
          next: (updated) => {
            this.isSubmitting.set(false);
            this.saved.emit({
              mode: st.mode,
              profileKey: updated.profileKey,
              selfAffected: this.isSelfTarget(),
              message: `Roles actualizados para ${updated.displayName}.`,
            });
          },
          error: (err) => {
            this.isSubmitting.set(false);
            this.errorMessage.set(
              this.extractError(err, 'No se pudieron actualizar los roles.'),
            );
          },
        });
      return;
    }

    if (st.mode === 'edit-email' && st.profile) {
      if (this.emailForm.invalid) {
        this.emailForm.markAllAsTouched();
        return;
      }
      this.isSubmitting.set(true);
      const targetKey = st.profile.profileKey;
      const email = this.emailForm.getRawValue().email!.trim().toLowerCase();
      this.accountsService.updateProfileEmail(targetKey, { email }).subscribe({
        next: (updated) => {
          this.isSubmitting.set(false);
          this.saved.emit({
            mode: st.mode,
            profileKey: updated.profileKey,
            selfAffected: this.isSelfTarget(),
            message: `Correo actualizado a ${updated.email}.`,
          });
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.errorMessage.set(this.extractError(err, 'No se pudo actualizar el correo.'));
        },
      });
      return;
    }

    if (st.mode === 'reset-password' && st.profile) {
      if (this.passwordForm.invalid) {
        this.passwordForm.markAllAsTouched();
        return;
      }
      this.isSubmitting.set(true);
      const targetKey = st.profile.profileKey;
      const password = this.passwordForm.getRawValue().password!;
      this.accountsService.resetProfilePassword(targetKey, { password }).subscribe({
        next: (res) => {
          this.isSubmitting.set(false);
          this.saved.emit({
            mode: st.mode,
            profileKey: res.profileKey,
            selfAffected: false,
            message: res.message,
          });
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.errorMessage.set(
            this.extractError(err, 'No se pudo resetear la contraseña.'),
          );
        },
      });
      return;
    }

    if (st.mode === 'delete-account' && st.profile) {
      if (this.isLastAdminTarget()) {
        this.errorMessage.set(
          'No se puede eliminar la cuenta del último administrador del sistema.',
        );
        return;
      }
      if (this.isSelfTarget() && !this.selfConfirmChecked()) {
        this.errorMessage.set(
          'Debe confirmar que comprende que cerrará su sesión inmediatamente.',
        );
        return;
      }
      this.isSubmitting.set(true);
      const targetKey = st.profile.profileKey;
      const displayName = st.profile.displayName;
      this.accountsService.deleteProfile(targetKey).subscribe({
        next: (res) => {
          this.isSubmitting.set(false);
          this.saved.emit({
            mode: st.mode,
            profileKey: res.profileKey,
            selfAffected: this.isSelfTarget(),
            message:
              res.preservedPlayerKey != null
                ? `Acceso de ${displayName} eliminado. Sus datos deportivos y financieros permanecen intactos.`
                : `Cuenta ${displayName} eliminada correctamente.`,
          });
        },
        error: (err) => {
          this.isSubmitting.set(false);
          this.errorMessage.set(this.extractError(err, 'No se pudo eliminar la cuenta.'));
        },
      });
    }
  }
}
