export interface LocalDirHandle {
  name: string;
  getDirectoryHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<LocalDirHandle>;
  getFileHandle(
    name: string,
    options?: { create?: boolean }
  ): Promise<{
    createWritable(): Promise<{
      write(data: string): Promise<void>;
      close(): Promise<void>;
    }>;
  }>;
}

export function isLocalFolderSyncSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "showDirectoryPicker" in window
  );
}

export async function pickLocalFolder(): Promise<LocalDirHandle | null> {
  if (!isLocalFolderSyncSupported()) return null;
  const picker = (
    window as unknown as {
      showDirectoryPicker: (opts?: { mode?: "readwrite" }) => Promise<LocalDirHandle>;
    }
  ).showDirectoryPicker;
  return picker({ mode: "readwrite" });
}

export async function writeFileToLocalFolder(
  rootHandle: LocalDirHandle,
  relativePath: string,
  content: string
): Promise<void> {
  const parts = relativePath.split("/").filter(Boolean);
  if (parts.length === 0) return;

  let currentDir = rootHandle;
  for (let i = 0; i < parts.length - 1; i++) {
    currentDir = await currentDir.getDirectoryHandle(parts[i], {
      create: true,
    });
  }

  const fileName = parts[parts.length - 1];
  const fileHandle = await currentDir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}
