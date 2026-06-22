import { getFileMetadata, uploadFile } from '@/lib/storage';

export const DEMO_VIDEO_KEY = 'demo/sample-workflow.mp4';

const DEMO_VIDEO_URL = 'https://download.samplelib.com/mp4/sample-5s.mp4';

/** Ensure a playable placeholder exists for the sample QA workflow demo. */
export async function ensureDemoVideoInStorage() {
  try {
    await getFileMetadata(DEMO_VIDEO_KEY);
    return;
  } catch {
    // not in storage yet
  }

  const res = await fetch(DEMO_VIDEO_URL);
  if (!res.ok) throw new Error('Could not download demo count video placeholder');
  const buffer = Buffer.from(await res.arrayBuffer());
  await uploadFile(DEMO_VIDEO_KEY, buffer, 'video/mp4');
}
