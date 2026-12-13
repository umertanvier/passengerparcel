import "server-only";
import type { IncomingFile } from "./service";

/** The files chosen in a form. An empty file input still sends one nameless, empty file. */
export async function readFiles(fd: FormData): Promise<IncomingFile[]> {
  const files = fd
    .getAll("files")
    .filter((f): f is File => f instanceof File && !(f.size === 0 && !f.name));
  return Promise.all(
    files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })),
  );
}

/**
 * Sends a private file. It is always a download and never cached or run: a
 * file from a stranger must not be able to act as a page of this site.
 */
export function fileResponse(
  file: { fileName: string; contentType: string; data: Uint8Array } | null,
) {
  if (!file) return new Response("Not found", { status: 404 });
  const ascii = file.fileName.replace(/[^\x20-\x7e]|["\\%]/g, "_");
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Length": String(file.data.byteLength),
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
