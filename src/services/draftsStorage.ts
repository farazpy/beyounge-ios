import AsyncStorage from '@react-native-async-storage/async-storage';
import type { MusicTrack } from '../types/models';

export interface PostDraft {
  id: string;
  userId: string;
  mode: 'post' | 'reel';
  content: string;
  tags: string;
  privacy: 'public' | 'followers' | 'private';
  commentsEnabled: boolean;
  imageUrl: string;
  videoUrl: string;
  musicTrack?: MusicTrack | null;
  updatedAt: number;
}

const keyFor = (uid: string) => {
  if (!uid.trim()) throw new Error('Sign in to access drafts.');
  return `beyounge_post_drafts_${uid}`;
};
const pendingWrites = new Map<string, Promise<unknown>>();
let draftSequence = 0;

function serializeWrite<T>(uid: string, operation: () => Promise<T>): Promise<T> {
  const previous = pendingWrites.get(uid) ?? Promise.resolve();
  const current = previous.catch(() => undefined).then(operation);
  pendingWrites.set(uid, current);
  void current.finally(() => {
    if (pendingWrites.get(uid) === current) pendingWrites.delete(uid);
  }).catch(() => {});
  return current;
}

export const DraftsStorage = {
  async list(uid: string): Promise<PostDraft[]> {
    const raw = await AsyncStorage.getItem(keyFor(uid));
    if (!raw) return [];
    const arr: unknown = JSON.parse(raw);
    if (!Array.isArray(arr)) throw new Error('Saved drafts could not be read.');
    return (arr as PostDraft[]).sort((a, b) => b.updatedAt - a.updatedAt);
  },

  async save(uid: string, draft: Omit<PostDraft, 'id' | 'userId' | 'updatedAt'> & { id?: string }): Promise<PostDraft> {
    return serializeWrite(uid, async () => {
    const existing = await this.list(uid);
    const id = draft.id || `draft_${Date.now()}_${++draftSequence}`;
    const item: PostDraft = {
      id,
      userId: uid,
      mode: draft.mode,
      content: draft.content,
      tags: draft.tags,
      privacy: draft.privacy,
      commentsEnabled: draft.commentsEnabled,
      imageUrl: draft.imageUrl,
      videoUrl: draft.videoUrl,
      musicTrack: draft.musicTrack ?? null,
      updatedAt: Date.now(),
    };
    const next = [item, ...existing.filter((d) => d.id !== id)];
    await AsyncStorage.setItem(keyFor(uid), JSON.stringify(next));
    return item;
    });
  },

  async remove(uid: string, id: string): Promise<void> {
    return serializeWrite(uid, async () => {
    const existing = await this.list(uid);
    const next = existing.filter((d) => d.id !== id);
    await AsyncStorage.setItem(keyFor(uid), JSON.stringify(next));
    });
  },
};
