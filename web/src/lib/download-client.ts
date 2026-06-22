/** Download via export record ID (preferred) or storage key. */
export async function downloadStoredFile(keyOrId: string, filename?: string, opts?: { byId?: boolean }) {
  const url = opts?.byId
    ? `/api/exports/${encodeURIComponent(keyOrId)}/download`
    : `/api/download?${new URLSearchParams({ key: keyOrId, ...(filename ? { filename } : {}) })}`;

  const res = await fetch(url);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error((err as { error?: string }).error || `Download failed (${res.status})`);
  }

  const blob = await res.blob();
  const name = filename || 'download';
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}
