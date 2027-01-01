import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { BackofficeLayout } from './backoffice-layout';

describe('BackofficeLayout', () => {
  let component: BackofficeLayout;
  let fixture: ComponentFixture<BackofficeLayout>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BackofficeLayout],
      providers: [provideRouter([])],
    })
    .compileComponents();

    fixture = TestBed.createComponent(BackofficeLayout);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
