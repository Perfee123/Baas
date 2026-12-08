import { toByteArray } from 'base64-js';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';
import type { createClerkSupabaseClient } from '@/lib/supabase';

export async function uploadWorkerPortfolioPhoto(
  client: ReturnType<typeof createClerkSupabaseClient>,
  profileId: string,
  uri: string | null | undefined,
  folderName: string
): Promise<string | null> {
  if (!uri) return null;
  if (/^https?:\/\//i.test(uri) || uri.startsWith('data:image/')) {
    return uri;
  }
  if (uri.startsWith(`${profileId}/`)) {
    const { data } = client.storage.from('worker-portfolio').getPublicUrl(uri);
    if (data?.publicUrl) return data.publicUrl;
    return uri;
  }
  try {
    const context = ImageManipulator.manipulate(uri);
    try {
      context.resize({ width: 1200 });
      const image = await context.renderAsync();
      try {
        const jpeg = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.72, base64: true });
        if (Platform.OS === 'web') URL.revokeObjectURL(jpeg.uri);
        if (!jpeg.base64) return null;
        const path = `${profileId}/${folderName}-${Date.now()}.jpg`;
        const bytes = toByteArray(jpeg.base64);
        const { error: pubErr } = await client.storage.from('worker-portfolio').upload(path, bytes.buffer as ArrayBuffer, {
          contentType: 'image/jpeg',
          cacheControl: '3600',
          upsert: true,
        });
        if (!pubErr) {
          const { data } = client.storage.from('worker-portfolio').getPublicUrl(path);
          if (data?.publicUrl) return data.publicUrl;
        }
        if (jpeg.base64.length < 350000) {
          return `data:image/jpeg;base64,${jpeg.base64}`;
        }
        const { error } = await client.storage.from('worker-media').upload(path, bytes.buffer as ArrayBuffer, {
          contentType: 'image/jpeg',
          cacheControl: '3600',
          upsert: true,
        });
        if (!error) return path;
        return null;
      } finally {
        image.release();
      }
    } finally {
      context.release();
    }
  } catch {
    return null;
  }
}
