import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';

@Component({
  selector: 'app-privacy-policy',
  imports: [RouterLink, AppIcon],
  templateUrl: './privacy-policy.html',
  styleUrl: '../../legal-page.css',
})
export class PrivacyPolicy {}
