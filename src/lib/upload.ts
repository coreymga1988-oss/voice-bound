export interface UploadResult {
  file_url: string;
  file_name: string;
  file_size: number;
  file_type: string;
}

export async function uploadFile(file: File): Promise<UploadResult> {
  if (file.size > 50 * 1024 * 1024) {
    throw new Error('File exceeds the 50 MB upload limit.');
  }
  const res = await fetch('/api/upload', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
      'X-PressPlay-Client': '1',
    },
    body: file,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Upload failed' }));
    throw new Error(err.error || 'Upload failed');
  }
  return res.json();
}

export function formatFileSize(bytes?: number): string {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
