import { bootstrapApplication } from '@angular/platform-browser';
import { environment } from './environments/environment';
import { appConfig } from './app/app.config';
import { App } from './app/app';

async function bootstrap(): Promise<void> {
  if (environment.mocksEnabled) {
    const { worker } = await import('./mocks/browser');
    await worker.start();
  }

  await bootstrapApplication(App, appConfig);
}

bootstrap().catch((error: unknown) => console.error(error));
