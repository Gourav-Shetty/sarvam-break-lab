import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** Concatenates audio chunks (mp3/opus/wav via ffmpeg; pcm by byte concat). */
export function concatProxyAudio(buffers: Buffer[], fmtKey: string): Buffer {
  if (buffers.length === 1) return buffers[0];
  if (fmtKey === "pcm") return Buffer.concat(buffers);
  const dir = mkdtempSync(join(tmpdir(), "cv-proxy-"));
  try {
    const inputs: string[] = [];
    const parts: string[] = [];
    buffers.forEach((buf, i) => {
      const file = join(dir, `chunk-${i}.${fmtKey}`);
      writeFileSync(file, buf);
      inputs.push("-i", file);
      parts.push(`[${i}:a]`);
    });
    const outFile = join(dir, `out.${fmtKey}`);
    const codecArgs =
      fmtKey === "mp3"
        ? ["-c:a", "libmp3lame", "-q:a", "4"]
        : fmtKey === "opus"
          ? ["-c:a", "libopus"]
          : ["-c:a", "pcm_s16le"];
    execFileSync("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-y",
      ...inputs,
      "-filter_complex", `${parts.join("")}concat=n=${buffers.length}:v=0:a=1[out]`,
      "-map", "[out]", ...codecArgs, outFile,
    ]);
    return readFileSync(outFile);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
