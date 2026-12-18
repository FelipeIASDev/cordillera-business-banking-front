import { setupWorker } from 'msw/browser';

import { createBankingHandlers } from './handlers';
import { BankingSimulation } from './simulation';

export const simulation = new BankingSimulation();
export const worker = setupWorker(...createBankingHandlers(simulation, window.location.origin));
