import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';

@Component({
  selector: 'app-finances-nav',
  imports: [RouterLink, RouterLinkActive, AppIcon],
  templateUrl: './finances-nav.html',
  styleUrl: './finances-nav.css',
})
export class FinancesNav {}
