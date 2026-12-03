import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { LiveApi } from './apiClient';
import { getVideoFormat } from '../utils/videoFormat';

/**
 * Picks, optionally crops/compresses, and uploads media to IDrive E2 via backend presigned URL.
 */
export async function pickAndUploadImage(options?: {
  folder?: string;
  aspect?: [number, number];
  maxWidth?: number;
}): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    throw new Error('Photo library permission is required to upload images.');
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: options?.aspect ?? [1, 1],
    quality: 0.85,
  });

  if (result.canceled || !result.assets?.[0]?.uri) {
    return null;
  }

  const manipulated = await ImageManipulator.manipulateAsync(
    result.assets[0].uri,
    [{ resize: { width: options?.maxWidth ?? 1080 } }],
    { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG }
  );

  return uploadFileToS3Presigned(manipulated.uri, {
    folder: options?.folder ?? 'avatars',
    contentType: 'image/jpeg',
    ext: 'jpg',
  });
}

export async function pickVideoAsset(): Promise<{ uri: string; duration?: number; contentType: string; ext: string } | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    throw new Error('Photo library permission is required to select videos.');
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['videos'],
    allowsEditing: true,
    quality: 0.8,
  });

  if (result.canceled || !result.assets?.[0]?.uri) {
    return null;
  }

  const asset = result.assets[0];
  const format = getVideoFormat(asset.mimeType ?? undefined, asset.fileName || asset.uri);
  return { uri: asset.uri, duration: asset.duration ?? undefined, ...format };
}

export async function uploadFileToS3Presigned(
  localUri: string,
  meta: { folder: string; contentType: string; ext: string }
): Promise<string> {
  const fileRes = await fetch(localUri);
  if (fileRes.status >= 400) throw new Error('Could not read the selected file. Please select it again.');
  const blob = await fileRes.blob();
  if (blob.size === 0) throw new Error('The selected file is empty. Please select another file.');
  const { uploadUrl, publicUrl } = await LiveApi.presignMediaUpload(meta);

  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': meta.contentType,
    },
    body: blob,
  });

  if (!putRes.ok) {
    throw new Error(`Upload failed (${putRes.status})`);
  }

  return publicUrl;
}
