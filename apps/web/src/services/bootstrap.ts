import { build } from '@colanode/core';
import { WebFileSystem } from '@colanode/web/services/file-system';
import { WebPathService } from '@colanode/web/services/path-service';

type BootstrapData = {
  version: string;
};

// What a read of the file gave: the data to work with, and the version the
// file really holds (null when there is no file, or none that can be read).
type BootstrapRead = {
  data: BootstrapData;
  stored: string | null;
};

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const createDefaultData = (): BootstrapData => ({
  version: build.version,
});

const parseBootstrap = (content: string): BootstrapRead => {
  try {
    const parsed = JSON.parse(content);
    const stored = typeof parsed.version === 'string' ? parsed.version : null;

    return {
      data: { version: parsed.version ?? build.version },
      stored,
    };
  } catch {
    return { data: createDefaultData(), stored: null };
  }
};

const readBootstrap = async (
  fs: WebFileSystem,
  path: string
): Promise<BootstrapRead> => {
  try {
    const data = await fs.readFile(path);
    const content = textDecoder.decode(data);
    return parseBootstrap(content);
  } catch {
    return { data: createDefaultData(), stored: null };
  }
};

const writeBootstrap = async (
  fs: WebFileSystem,
  path: string,
  data: BootstrapData
): Promise<void> => {
  const payload: BootstrapData = {
    version: data.version,
  };

  const content = JSON.stringify(payload, null, 2);
  await fs.writeFile(path, textEncoder.encode(content));
};

export class WebBootstrapService {
  private data: BootstrapData;
  private storedVersion: string | null;
  private readonly fs: WebFileSystem;
  private readonly bootstrapPath: string;
  private readonly requiresFreshInstall: boolean;

  private constructor(options: {
    fs: WebFileSystem;
    data: BootstrapData;
    storedVersion: string | null;
    bootstrapPath: string;
    requiresFreshInstall: boolean;
  }) {
    this.fs = options.fs;
    this.data = options.data;
    this.storedVersion = options.storedVersion;
    this.bootstrapPath = options.bootstrapPath;
    this.requiresFreshInstall = options.requiresFreshInstall;
  }

  public static async create(
    paths: WebPathService,
    fs: WebFileSystem = new WebFileSystem()
  ): Promise<WebBootstrapService> {
    const bootstrapPath = paths.bootstrap;

    const [bootstrapExists, tempExists] = await Promise.all([
      fs.exists(bootstrapPath),
      fs.exists(paths.temp),
    ]);

    const requiresFreshInstall = !bootstrapExists && tempExists;
    const read: BootstrapRead = bootstrapExists
      ? await readBootstrap(fs, bootstrapPath)
      : { data: createDefaultData(), stored: null };

    const service = new WebBootstrapService({
      fs,
      data: read.data,
      storedVersion: read.stored,
      bootstrapPath,
      requiresFreshInstall,
    });

    return service;
  }

  private async save(): Promise<void> {
    await writeBootstrap(this.fs, this.bootstrapPath, this.data);
    this.storedVersion = this.data.version;
  }

  public get needsFreshInstall(): boolean {
    return this.requiresFreshInstall;
  }

  public get version(): string {
    return this.data.version;
  }

  // Called at every start with the running version. The file is only written
  // when it does not already say so: rewriting it each time is a handful of
  // file operations that, in the middle of a sync, cost the start about two
  // seconds for nothing. A file that is missing or unreadable is always
  // written, since its mere presence is what tells a later start that this
  // is not a fresh install.
  public async updateVersion(version: string): Promise<void> {
    this.data.version = version;
    if (this.storedVersion === version) {
      return;
    }

    await this.save();
  }
}
