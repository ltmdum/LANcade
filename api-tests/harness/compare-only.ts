import { VitestSnapshotEnvironment } from 'vitest/snapshot';

/**
 * The snapshot files of a run against any server but Node's, which only compares with
 * them: snapshots are only ever written from Node.
 */
class CompareOnly extends VitestSnapshotEnvironment {
  /**
   * Refuse to write a snapshot file, as a new or updated snapshot would.
   * @param filepath The file.
   */
  override async saveSnapshotFile(filepath: string): Promise<void> {
    refuse(filepath);
  }

  /**
   * Refuse to remove a snapshot file, as updating a file's last snapshots away would.
   * @param filepath The file.
   */
  override async removeSnapshotFile(filepath: string): Promise<void> {
    refuse(filepath);
  }
}

/**
 * Fail the run rather than change a snapshot file.
 * @param filepath The file.
 */
function refuse(filepath: string): never {
  throw new Error(`Snapshots are only written from Node: run "npm run test:node -w api-tests" to write ${filepath}.`);
}

export default new CompareOnly();
