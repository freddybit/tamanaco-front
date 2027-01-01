import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';

@Component({
  selector: 'app-terms-of-use',
  imports: [RouterLink, AppIcon],
  templateUrl: './terms-of-use.html',
  styleUrl: '../../legal-page.css',
})
export class TermsOfUse {}
