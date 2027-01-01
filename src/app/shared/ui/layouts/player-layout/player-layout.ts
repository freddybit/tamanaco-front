import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PlayerSidebar } from '../../sidebars/player-sidebar/player-sidebar';
import { BackofficeFooter } from '../../footers/backoffice-footer/backoffice-footer';

@Component({
  selector: 'app-player-layout',
  imports: [RouterOutlet, PlayerSidebar, BackofficeFooter],
  templateUrl: './player-layout.html',
  styleUrl: './player-layout.css',
})
export class PlayerLayout {}
