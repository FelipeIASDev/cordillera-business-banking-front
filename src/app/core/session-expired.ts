import { Component } from '@angular/core';

@Component({
  selector: 'app-session-expired',
  template: `
    <main>
      <h2>Sesión vencida</h2>
      <p>Tu sesión terminó. Vuelve a ingresar desde la banca empresarial.</p>
    </main>
  `,
})
export class SessionExpired {}
