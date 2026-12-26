import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { AccountsService } from './accounts.service';

describe('AccountsService (SPEC-028)', () => {
  let service: AccountsService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AccountsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('calls all 8 /accounts/** endpoints with exact HTTP methods and payloads', () => {
    service.getProfiles().subscribe();
    httpMock.expectOne(`${environment.apiUrl}/accounts/profiles`).flush([]);

    service.getRoles().subscribe();
    httpMock.expectOne(`${environment.apiUrl}/accounts/roles`).flush([]);

    service.getUnlinkedPlayers().subscribe();
    httpMock.expectOne(`${environment.apiUrl}/accounts/unlinked-players`).flush([]);

    service
      .createProfile({ email: 'staff@tamanaco.test', password: 'Password123!', roleNames: ['STAFF'] })
      .subscribe();
    const postReq = httpMock.expectOne(`${environment.apiUrl}/accounts/profiles`);
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body.roleNames).toEqual(['STAFF']);
    postReq.flush({});

    service.updateProfileRoles(5, { roleNames: ['ADMIN', 'STAFF'] }).subscribe();
    const putReq = httpMock.expectOne(`${environment.apiUrl}/accounts/profiles/5/roles`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body.roleNames).toEqual(['ADMIN', 'STAFF']);
    putReq.flush({});

    service.updateProfileEmail(5, { email: 'nuevo@tamanaco.test' }).subscribe();
    const emailReq = httpMock.expectOne(`${environment.apiUrl}/accounts/profiles/5/email`);
    expect(emailReq.request.method).toBe('PATCH');
    expect(emailReq.request.body.email).toBe('nuevo@tamanaco.test');
    emailReq.flush({});

    service.resetProfilePassword(5, { password: 'NewPassword123!' }).subscribe();
    const pwdReq = httpMock.expectOne(`${environment.apiUrl}/accounts/profiles/5/password`);
    expect(pwdReq.request.method).toBe('PATCH');
    expect(pwdReq.request.body.password).toBe('NewPassword123!');
    pwdReq.flush({ message: 'OK', profileKey: 5 });

    service.deleteProfile(5).subscribe();
    const delReq = httpMock.expectOne(`${environment.apiUrl}/accounts/profiles/5`);
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush({ message: 'OK', profileKey: 5, preservedPlayerKey: null });
  });
});
