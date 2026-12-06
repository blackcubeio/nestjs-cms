/**
 * The test suite of the package — a real Nest application, a real MySQL / MariaDB database, real rows, no mock.
 *
 * The tests run as ES modules (`--experimental-vm-modules` in `npm test`, `useESM` here), as the package and the
 * NestJS 12 packages are. The spec files are in `tests/`. They run one after the other: the suites on the database
 * share the tables of dcore.
 */
export default {
    maxWorkers: 1,
    moduleFileExtensions: ['js', 'json', 'ts'],
    rootDir: '.',
    roots: ['<rootDir>/tests'],
    testRegex: '.*\\.spec\\.ts$',
    extensionsToTreatAsEsm: ['.ts'],
    transform: {
        '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.spec.json', useESM: true }],
    },
    testEnvironment: 'node',
};
