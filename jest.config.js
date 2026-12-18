const { createCjsPreset } = require('jest-preset-angular/presets');

module.exports = {
  projects: [
    {
      ...createCjsPreset(),
      displayName: 'angular',
      setupFilesAfterEnv: ['<rootDir>/setup-jest.ts'],
      testMatch: ['<rootDir>/src/app/**/*.spec.ts'],
    },
    {
      ...createCjsPreset(),
      displayName: 'mock-api',
      testEnvironment: 'node',
      transformIgnorePatterns: ['node_modules/(?!(until-async/|.*\\.mjs$))'],
      testMatch: ['<rootDir>/src/mocks/**/*.spec.ts'],
    },
  ],
  collectCoverageFrom: ['src/**/*.ts', '!src/**/*.spec.ts', '!src/main.ts'],
};
