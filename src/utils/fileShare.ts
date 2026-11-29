import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

function triggerBrowserDownload(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function exportOrShareTextFile(
  filename: string,
  content: string,
  mimeType: string,
  preferShare = false
): Promise<'shared' | 'downloaded'> {
  if (Capacitor.isNativePlatform()) {
    try {
      const writeResult = await Filesystem.writeFile({
        path: filename,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });

      const canShareRes = await Share.canShare();
      if (canShareRes.value) {
        await Share.share({
          title: filename,
          dialogTitle: `Save or share ${filename}`,
          files: [writeResult.uri],
        });
        return 'shared';
      }

      await Filesystem.writeFile({
        path: filename,
        data: content,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
      });
      return 'downloaded';
    } catch {
      // Fall through to browser blob download if plugin unavailable
    }
  }

  if (preferShare && typeof navigator !== 'undefined' && navigator.share) {
    try {
      const file = new File([content], filename, { type: mimeType });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: filename,
          files: [file],
        });
        return 'shared';
      }
    } catch {
      // User dismissed share or share unsupported for file type; fallback to download
    }
  }

  triggerBrowserDownload(filename, content, mimeType);
  return 'downloaded';
}
