import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import {
  ColumnDef,
  createAngularTable,
  FlexRenderDirective,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  SortingState,
} from '@tanstack/angular-table';
import { Player, PlayerTable } from '../../../../shared/models/player.model';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { Router } from '@angular/router';

@Component({
  selector: 'players-table',
  standalone: true,
  imports: [FlexRenderDirective, AppIcon, EmptyState],
  templateUrl: './players-table.html',
  styleUrl: './players-table.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayersTable {
  readonly router = inject(Router);

  readonly players = input.required<Player[]>();
  readonly deletePlayer = output<PlayerTable>();
  readonly failedPhotoKeys = signal<Set<number>>(new Set());

  hasValidPhoto(row: PlayerTable): boolean {
    return Boolean(row.photoOneUrl || row.photoOne) && !this.failedPhotoKeys().has(row.profileKey);
  }

  markPhotoFailed(profileKey: number): void {
    const next = new Set(this.failedPhotoKeys());
    next.add(profileKey);
    this.failedPhotoKeys.set(next);
  }

  readonly dataPlayers = computed<PlayerTable[]>(() => {
    return this.players().map((player) => {
      const docType = player.identityDocument?.type?.trim() || null;
      const docNumber = player.identityDocument?.docNumber?.trim() || null;
      const emails: string[] = Array.isArray(player.emails)
        ? player.emails
            .map((item) => item.address?.trim())
            .filter((addr): addr is string => Boolean(addr))
        : [];
      const categories: string[] = Array.isArray(player.playerTennisCategories)
        ? player.playerTennisCategories
            .map((item) => item.tennisCategory?.categoryName)
            .filter((name): name is string => Boolean(name))
        : [];
      const clubName: string[] = Array.isArray(player.playerClubs)
        ? player.playerClubs
            .map((item) => item.club?.clubName)
            .filter((name): name is string => Boolean(name))
        : [];

      return {
        profileKey: player.profileKey,
        firstName: player.firstName,
        secondName: player.secondName,
        firstLastname: player.firstLastname,
        secondLastname: player.secondLastname,
        birthday: player.birthday,
        sex: player.sex,
        photoOne: player.photoOne,
        photoOneUrl: player.photoOneUrl,
        docType,
        docNumber,
        emails,
        categories,
        clubName,
      };
    });
  });

  readonly sorting = signal<SortingState>([]);
  readonly globalFilter = signal<string>('');
  readonly sexFilter = signal<'ALL' | 'M' | 'F'>('ALL');
  readonly pagination = signal({ pageIndex: 0, pageSize: 10 });

  private isMale(sex?: string | null): boolean {
    const v = (sex ?? '').trim().toUpperCase();
    return v === 'M' || v === 'MASCULINO';
  }

  private isFemale(sex?: string | null): boolean {
    const v = (sex ?? '').trim().toUpperCase();
    return v === 'F' || v === 'FEMENINO';
  }

  readonly maleCount = computed(() => this.dataPlayers().filter((p) => this.isMale(p.sex)).length);
  readonly femaleCount = computed(() => this.dataPlayers().filter((p) => this.isFemale(p.sex)).length);

  readonly filteredPlayers = computed<PlayerTable[]>(() => {
    const filter = this.sexFilter();
    const list = this.dataPlayers();
    if (filter === 'M') return list.filter((p) => this.isMale(p.sex));
    if (filter === 'F') return list.filter((p) => this.isFemale(p.sex));
    return list;
  });

  setSexFilter(value: 'ALL' | 'M' | 'F'): void {
    this.sexFilter.set(value);
    this.pagination.update((p) => ({ ...p, pageIndex: 0 }));
  }

  readonly columns: ColumnDef<PlayerTable>[] = [
    {
      accessorKey: 'firstName',
      header: 'Nombre',
      cell: (info) => this.fullName(info.row.original),
    },
    {
      accessorKey: 'docNumber',
      header: 'Cédula',
      cell: (info) => {
        const row = info.row.original;
        return row.docNumber ? (row.docType ? `${row.docType}-${row.docNumber}` : row.docNumber) : 'N/A';
      },
    },
    {
      accessorKey: 'categories',
      header: 'Categorías',
      cell: (info) => {
        const row = info.row.original;
        return row.categories && row.categories.length > 0 ? row.categories.join(', ') : 'N/A';
      },
    },
    {
      accessorKey: 'clubName',
      header: 'Club',
      cell: (info) => {
        const row = info.row.original;
        return row.clubName && row.clubName.length > 0 ? row.clubName.join(', ') : 'N/A';
      },
    },
    {
      id: 'actions',
      header: 'Acciones',
      enableSorting: false,
      cell: (info) => info.row.original.profileKey,
    },
  ];

  readonly table = createAngularTable(() => ({
    data: this.filteredPlayers(),
    columns: this.columns,
    state: {
      sorting: this.sorting(),
      globalFilter: this.globalFilter(),
      pagination: this.pagination(),
    },
    onSortingChange: (updater) => {
      typeof updater === 'function' ? this.sorting.update(updater) : this.sorting.set(updater);
    },
    onGlobalFilterChange: (updater) => {
      typeof updater === 'function'
        ? this.globalFilter.update(updater)
        : this.globalFilter.set(updater);
    },
    onPaginationChange: (updater) => {
      typeof updater === 'function'
        ? this.pagination.update(updater)
        : this.pagination.set(updater);
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    globalFilterFn: (row, _columnId, filterValue) => {
      const rawQuery = String(filterValue ?? '').trim().toLowerCase();
      if (!rawQuery) return true;
      const compactQuery = rawQuery.replace(/[-.\s]+/g, '');
      const p = row.original;

      if (this.fullName(p).toLowerCase().includes(rawQuery)) return true;
      if ((p.emails ?? []).some((e) => e.toLowerCase().includes(rawQuery))) return true;

      if (compactQuery.length > 0 && p.docNumber) {
        const fullDocCompact = `${p.docType ?? ''}${p.docNumber}`.toLowerCase().replace(/[-.\s]+/g, '');
        const numOnlyCompact = p.docNumber.toLowerCase().replace(/[-.\s]+/g, '');
        if (fullDocCompact.includes(compactQuery) || numOnlyCompact.includes(compactQuery)) {
          return true;
        }
      }

      if ((p.categories ?? []).some((c) => c.toLowerCase().includes(rawQuery))) return true;
      if ((p.clubName ?? []).some((c) => c.toLowerCase().includes(rawQuery))) return true;
      return false;
    },
  }));

  fullName(row: PlayerTable): string {
    return `${row.firstName} ${row.secondName || ''} ${row.firstLastname} ${row.secondLastname || ''}`
      .replace(/\s+/g, ' ')
      .trim();
  }

  initials(row: PlayerTable): string {
    return `${row.firstName?.[0] ?? ''}${row.firstLastname?.[0] ?? ''}`.toUpperCase() || 'CT';
  }

  onSearch(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.table.setGlobalFilter(input.value);
    this.pagination.update((p) => ({ ...p, pageIndex: 0 }));
  }

  sortIndicator(sortDirection: false | 'asc' | 'desc'): string | null {
    if (sortDirection === 'asc') return ' ▲';
    if (sortDirection === 'desc') return ' ▼';
    return null;
  }

  detailsPlayer(profileKey: number): void {
    this.router.navigate(['/backoffice/players', profileKey]);
  }

  editPlayer(profileKey: number): void {
    this.router.navigate(['/backoffice/players', profileKey, 'edit']);
  }

  requestDeletePlayer(player: PlayerTable): void {
    this.deletePlayer.emit(player);
  }
}
