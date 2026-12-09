/** Unit tests: no network, no database. Engine responses come from test/fixtures. */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src', '<rootDir>/test'],
  testMatch: ['**/*.spec.ts'],
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }] },
  moduleFileExtensions: ['ts', 'js', 'json'],
  // Path aliases: keep in step with tsconfig.json "paths".
  moduleNameMapper: {
    '^@api/(.*)$': '<rootDir>/src/api/$1',
    '^@common$': '<rootDir>/src/common',
    '^@entities$': '<rootDir>/src/entities',
    '^@lib/(.*)$': '<rootDir>/src/lib/$1',
    '^@repositories$': '<rootDir>/src/repositories'
  }
};
