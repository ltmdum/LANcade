import { fileURLToPath } from 'node:url';
import { createGenerator } from 'ts-json-schema-generator';
import type { TestProject } from 'vitest/node';
import { PAYLOAD_TYPES } from './payload-types.js';
import { typeNames, type PayloadDefinitions } from './schemas.js';

/**
 * Generate the JSON Schema of every type the payload table names, from the shared
 * types' source, and hand them to the cases. Nothing is written to disk.
 * @param project The suite's project, which provides values to the cases.
 */
export default function setup(project: TestProject): void {
  const generator = createGenerator({
    path: fileURLToPath(new URL('../../shared/src/index.ts', import.meta.url)),
    tsconfig: fileURLToPath(new URL('../../shared/tsconfig.json', import.meta.url)),
    // The build type-checks the shared types.
    skipTypeCheck: true,
  });
  const definitions: PayloadDefinitions = {};
  for (const name of new Set(Object.values(PAYLOAD_TYPES).flatMap(typeNames))) {
    Object.assign(definitions, generator.createSchema(name).definitions);
  }
  project.provide('payloadDefinitions', definitions);
}
