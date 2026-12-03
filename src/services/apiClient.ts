import { AppConfig } from '../config/appConfig';
import {
  ActivityRecord,
  AiCheckinItem,
  AiCoachProfile,
  AiHubResponse,
  CoachClientCare,
  CoachPortalOverview,
  CoachSummary,
  ConsultationSlot,
  ConversationSummary,
  DashboardTodayResponse,
  DirectMessage,
  ExerciseDefinition,
  FoodItem,
  LiveStreamSummary,
  MusicTrack,
  NutritionLog,
  PostComment,
  PostItem,
  PublicUserResponse,
  ShopCategory,
  ShopProduct,
  StoryItem,
  UserAchievement,
  UserIntegration,
  UserProfile,
  WorkoutExerciseLog,
  WorkoutLog,
  WorkoutTemplate,
} from '../types/models';
import { getFirebaseAuth } from './firebase';

function getBackendUrl(): string {
  return AppConfig.backendApiBaseUrl.trim().replace(/\/+$/, '');
}

async function authFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const auth = getFirebaseAuth();
  const user = auth?.currentUser;
  if (!user) {
    throw new Error('Authentication required. Please sign in again.');
  }
  const token = await user.getIdToken();
  const baseUrl = getBackendUrl();
  if (!baseUrl) {
    throw new Error('EXPO_PUBLIC_BACKEND_API_URL is not configured in .env.');
  }

  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });

  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    throw new Error(`Unexpected response from server (${res.status}).`);
  }

  if (!res.ok) {
    throw new Error(
      typeof json.error === 'string' ? json.error : `Request failed (${res.status})`
    );
  }
  return json as T;
}

/**
 * All Beyounge iOS data reads/writes go directly through the shared MySQL REST API
 * (`beyounge-ios-api`), matching Android's `MySqlRepository.kt` schema.
 */
export const LiveApi = {
  isUsingMySqlBackend(): boolean {
    return getBackendUrl().length > 0;
  },

  async getMe(): Promise<UserProfile> {
    const data = await authFetch<{ profile: UserProfile }>('/v1/me');
    return data.profile;
  },

  async updateMe(patch: Partial<UserProfile>): Promise<UserProfile> {
    const data = await authFetch<{ profile: UserProfile }>('/v1/me', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    return data.profile;
  },

  async checkUsernameAvailable(username: string): Promise<{ available: boolean; reason?: string }> {
    return authFetch<{ available: boolean; reason?: string }>(
      `/v1/onboarding/check-username?username=${encodeURIComponent(username)}`
    );
  },

  async checkPhoneAvailable(phone: string): Promise<{ available: boolean; reason?: string }> {
    return authFetch<{ available: boolean; reason?: string }>(
      `/v1/onboarding/check-phone?phone=${encodeURIComponent(phone)}`
    );
  },

  async markPasswordSet(password: string): Promise<void> {
    await authFetch('/v1/auth/mark-password-set', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
  },

  async getDashboardToday(): Promise<DashboardTodayResponse> {
    const tzOffset = new Date().getTimezoneOffset();
    return authFetch<DashboardTodayResponse>(
      `/v1/dashboard/today?tzOffsetMinutes=${encodeURIComponent(String(tzOffset))}`
    );
  },

  async getExercises(): Promise<ExerciseDefinition[]> {
    const data = await authFetch<{ exercises: ExerciseDefinition[] }>('/v1/exercises');
    return data.exercises;
  },

  async createCustomExercise(input: {
    name: string;
    category: string;
    description?: string;
  }): Promise<ExerciseDefinition> {
    const data = await authFetch<{ exercise: ExerciseDefinition }>('/v1/exercises', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.exercise;
  },

  async getWorkoutTemplates(): Promise<WorkoutTemplate[]> {
    const data = await authFetch<{ templates: WorkoutTemplate[] }>('/v1/workout-templates');
    return data.templates;
  },

  async createWorkoutTemplate(input: {
    title: string;
    description?: string;
    exercises: string[];
  }): Promise<WorkoutTemplate> {
    const data = await authFetch<{ template: WorkoutTemplate }>('/v1/workout-templates', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.template;
  },

  async deleteWorkoutTemplate(id: string): Promise<void> {
    await authFetch(`/v1/workout-templates/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async recalculateFitnessScore(): Promise<{ fitnessScore: number; scoreUpdatedAt: number }> {
    return authFetch<{ fitnessScore: number; scoreUpdatedAt: number }>(
      '/v1/fitness/recalculate-score',
      { method: 'POST' }
    );
  },

  async getWorkouts(): Promise<WorkoutLog[]> {
    const data = await authFetch<{ workouts: WorkoutLog[] }>('/v1/workouts');
    return data.workouts;
  },

  async saveWorkout(input: {
    title: string;
    durationSeconds: number;
    exercises: WorkoutExerciseLog[];
  }, requestId?: string): Promise<WorkoutLog> {
    const data = await authFetch<{ workout: WorkoutLog }>('/v1/workouts', {
      method: 'POST',
      body: JSON.stringify({ ...input, requestId }),
    });
    return data.workout;
  },

  async addNutritionLog(input: {
    type: 'water' | 'food' | 'calories';
    name: string;
    amountMl?: number;
    calories?: number;
    protein?: number;
    fat?: number;
    carbohydrates?: number;
    fiber?: number;
  }, requestId?: string): Promise<NutritionLog> {
    const data = await authFetch<{ log: NutritionLog }>('/v1/nutrition', {
      method: 'POST',
      body: JSON.stringify({ ...input, requestId }),
    });
    return data.log;
  },

  async deleteNutritionLog(id: string): Promise<void> {
    await authFetch(`/v1/nutrition/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async searchFoods(queryText: string): Promise<FoodItem[]> {
    const data = await authFetch<{ foods: FoodItem[] }>(
      `/v1/foods/search?q=${encodeURIComponent(queryText)}`
    );
    return data.foods;
  },

  async syncDailyHealth(input: {
    date: string;
    steps: number;
    activeCaloriesBurnedKcal?: number;
    exerciseDurationMinutes?: number;
    waterIntakeMl?: number;
    weightKg?: number;
  }): Promise<void> {
    await authFetch('/v1/health/sync-daily', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async getActivities(): Promise<ActivityRecord[]> {
    const data = await authFetch<{ activities: ActivityRecord[] }>('/v1/activities');
    return data.activities;
  },

  async logActivity(eventType: string, metadata: Record<string, unknown>, requestId?: string): Promise<void> {
    await authFetch('/v1/activities', {
      method: 'POST',
      body: JSON.stringify({ eventType, metadata, requestId }),
    });
  },

  async presignMediaUpload(input: {
    folder: string;
    contentType: string;
    ext: string;
  }): Promise<{ uploadUrl: string; publicUrl: string; key: string }> {
    return authFetch<{ uploadUrl: string; publicUrl: string; key: string }>('/v1/media/presign', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async searchMusic(queryText = ''): Promise<MusicTrack[]> {
    const data = await authFetch<{ tracks: MusicTrack[] }>(
      `/v1/music/search?q=${encodeURIComponent(queryText)}`
    );
    return data.tracks;
  },

  async getPublicUserProfile(uid: string): Promise<PublicUserResponse> {
    return authFetch<PublicUserResponse>(`/v1/users/${encodeURIComponent(uid)}`);
  },

  async followUser(uid: string): Promise<{ status: string }> {
    return authFetch<{ status: string }>(`/v1/users/${encodeURIComponent(uid)}/follow`, {
      method: 'POST',
    });
  },

  async unfollowUser(uid: string): Promise<{ status: string }> {
    return authFetch<{ status: string }>(`/v1/users/${encodeURIComponent(uid)}/follow`, {
      method: 'DELETE',
    });
  },

  async getFollowers(uid: string): Promise<UserProfile[]> {
    const data = await authFetch<{ users: UserProfile[] }>(
      `/v1/users/${encodeURIComponent(uid)}/followers`
    );
    return data.users;
  },

  async getFollowing(uid: string): Promise<UserProfile[]> {
    const data = await authFetch<{ users: UserProfile[] }>(
      `/v1/users/${encodeURIComponent(uid)}/following`
    );
    return data.users;
  },

  async getFollowRequests(): Promise<UserProfile[]> {
    const data = await authFetch<{ requests: UserProfile[] }>('/v1/follow-requests');
    return data.requests;
  },

  async respondFollowRequest(followerId: string, accept: boolean): Promise<void> {
    await authFetch(`/v1/follow-requests/${encodeURIComponent(followerId)}/respond`, {
      method: 'POST',
      body: JSON.stringify({ accept }),
    });
  },

  async getBlockedUsers(): Promise<UserProfile[]> {
    const data = await authFetch<{ users: UserProfile[] }>('/v1/blocked-users');
    return data.users;
  },

  async blockUser(uid: string): Promise<void> {
    await authFetch(`/v1/users/${encodeURIComponent(uid)}/block`, { method: 'POST' });
  },

  async unblockUser(uid: string): Promise<void> {
    await authFetch(`/v1/users/${encodeURIComponent(uid)}/block`, { method: 'DELETE' });
  },

  async getIntegrations(): Promise<UserIntegration[]> {
    const data = await authFetch<{ integrations: UserIntegration[] }>('/v1/integrations');
    return data.integrations;
  },

  async updateIntegration(
    provider: string,
    connected: boolean,
    accountName = ''
  ): Promise<void> {
    await authFetch(`/v1/integrations/${encodeURIComponent(provider)}`, {
      method: 'PUT',
      body: JSON.stringify({ connected, accountName }),
    });
  },

  async getPostsFeed(params?: {
    type?: 'post' | 'reel' | 'mixed';
    sort?: 'following' | 'explore' | 'coaches';
    userId?: string;
    limit?: number;
    offset?: number;
  }): Promise<PostItem[]> {
    const qs = new URLSearchParams();
    if (params?.type && params.type !== 'mixed') qs.set('type', params.type);
    if (params?.sort) qs.set('sort', params.sort);
    if (params?.userId) qs.set('userId', params.userId);
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.offset) qs.set('offset', String(params.offset));
    const q = qs.toString() ? `?${qs.toString()}` : '';
    const data = await authFetch<{ posts: PostItem[] }>(`/v1/posts/feed${q}`);
    return data.posts;
  },

  async getSavedPosts(): Promise<PostItem[]> {
    const data = await authFetch<{ posts: PostItem[] }>('/v1/posts/saved');
    return data.posts;
  },

  async getPostById(id: string): Promise<PostItem> {
    const data = await authFetch<{ post: PostItem }>(`/v1/posts/${encodeURIComponent(id)}`);
    return data.post;
  },

  async createPost(input: {
    content: string;
    imageUrl?: string;
    videoUrl?: string;
    coverImageUrl?: string;
    postType?: 'post' | 'reel';
    privacy?: 'public' | 'followers' | 'private';
    tags?: string;
    commentsEnabled?: boolean;
    musicTrack?: MusicTrack | null;
  }, requestId?: string): Promise<{ id: string; timestamp: number }> {
    return authFetch<{ id: string; timestamp: number }>('/v1/posts', {
      method: 'POST',
      body: JSON.stringify({ ...input, requestId }),
    });
  },

  async updatePost(
    id: string,
    input: { content: string; privacy?: string; tags?: string }
  ): Promise<void> {
    await authFetch(`/v1/posts/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  async deletePost(id: string): Promise<void> {
    await authFetch(`/v1/posts/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async togglePostLike(id: string): Promise<{ liked: boolean }> {
    return authFetch<{ liked: boolean }>(`/v1/posts/${encodeURIComponent(id)}/like`, {
      method: 'POST',
    });
  },

  async setPostLike(id: string, liked: boolean): Promise<{ liked: boolean }> {
    return authFetch<{ liked: boolean }>(`/v1/posts/${encodeURIComponent(id)}/like`, {
      method: 'PUT',
      body: JSON.stringify({ liked }),
    });
  },

  async togglePostSave(id: string): Promise<{ saved: boolean }> {
    return authFetch<{ saved: boolean }>(`/v1/posts/${encodeURIComponent(id)}/save`, {
      method: 'POST',
    });
  },

  async setPostSave(id: string, saved: boolean): Promise<{ saved: boolean }> {
    return authFetch<{ saved: boolean }>(`/v1/posts/${encodeURIComponent(id)}/save`, {
      method: 'PUT',
      body: JSON.stringify({ saved }),
    });
  },

  async recordPostShare(id: string): Promise<void> {
    await authFetch(`/v1/posts/${encodeURIComponent(id)}/share`, { method: 'POST' });
  },

  async reportPost(
    id: string,
    reasonCategory: string,
    additionalDetails = ''
  ): Promise<void> {
    await authFetch(`/v1/posts/${encodeURIComponent(id)}/report`, {
      method: 'POST',
      body: JSON.stringify({ reasonCategory, additionalDetails }),
    });
  },

  async getPostComments(id: string): Promise<PostComment[]> {
    const data = await authFetch<{ comments: PostComment[] }>(
      `/v1/posts/${encodeURIComponent(id)}/comments`
    );
    return data.comments;
  },

  async addPostComment(id: string, content: string, requestId?: string): Promise<PostComment> {
    const data = await authFetch<{ comment: PostComment }>(
      `/v1/posts/${encodeURIComponent(id)}/comments`,
      {
        method: 'POST',
        body: JSON.stringify({ content, requestId }),
      }
    );
    return data.comment;
  },

  async getStories(): Promise<StoryItem[]> {
    const data = await authFetch<{ stories: StoryItem[] }>('/v1/stories');
    return data.stories;
  },

  async createStory(input: {
    mediaUrl: string;
    mediaType?: 'image' | 'video';
    caption?: string;
    musicTrack?: MusicTrack | null;
    workoutStickerJson?: Record<string, unknown> | null;
  }, requestId?: string): Promise<{ id: string; timestamp: number }> {
    return authFetch<{ id: string; timestamp: number }>('/v1/stories', {
      method: 'POST',
      body: JSON.stringify({ ...input, requestId }),
    });
  },

  async markStoryViewed(id: string): Promise<void> {
    await authFetch(`/v1/stories/${encodeURIComponent(id)}/view`, { method: 'POST' });
  },

  async searchExplore(query = ''): Promise<{ users: UserProfile[]; posts: PostItem[] }> {
    return authFetch<{ users: UserProfile[]; posts: PostItem[] }>(
      `/v1/explore/search?q=${encodeURIComponent(query)}`
    );
  },

  async getCommunityOverview(offset = 0): Promise<{
    topUsers: UserProfile[];
    members: UserProfile[];
    liveStreams: LiveStreamSummary[];
    requestedIds: string[];
  }> {
    return authFetch(`/v1/community/overview?offset=${offset}`);
  },

  async syncContacts(
    contacts: Array<{ phone?: string; email?: string }>
  ): Promise<UserProfile[]> {
    const data = await authFetch<{ matches: UserProfile[] }>('/v1/contacts/sync', {
      method: 'POST',
      body: JSON.stringify({ contacts }),
    });
    return data.matches;
  },

  async getConversations(): Promise<ConversationSummary[]> {
    const data = await authFetch<{ conversations: ConversationSummary[] }>(
      '/v1/messages/conversations'
    );
    return data.conversations;
  },

  async getMessagesWith(partnerId: string): Promise<DirectMessage[]> {
    const data = await authFetch<{ messages: DirectMessage[] }>(
      `/v1/messages/${encodeURIComponent(partnerId)}`
    );
    return data.messages;
  },

  async getChatMeta(partnerId: string, before?: { timestamp: number; id: string }): Promise<{ messages: DirectMessage[]; isMuted: boolean; isFlagged: boolean; hasMore: boolean }> {
    const params = before ? `?beforeTimestamp=${encodeURIComponent(String(before.timestamp))}&beforeId=${encodeURIComponent(before.id)}` : '';
    return authFetch(`/v1/messages/${encodeURIComponent(partnerId)}${params}`);
  },

  async toggleMuteChat(partnerId: string): Promise<{ muted: boolean }> {
    return authFetch(`/v1/messages/${encodeURIComponent(partnerId)}/mute`, { method: 'POST' });
  },

  async setChatMuted(partnerId: string, muted: boolean): Promise<{ muted: boolean }> {
    return authFetch(`/v1/messages/${encodeURIComponent(partnerId)}/mute`, {
      method: 'PUT',
      body: JSON.stringify({ muted }),
    });
  },

  async flagChat(partnerId: string): Promise<void> {
    await authFetch(`/v1/messages/${encodeURIComponent(partnerId)}/flag`, { method: 'POST' });
  },

  async sendMessageTo(
    partnerId: string,
    input: { content?: string; mediaUrl?: string; messageId?: string }
  ): Promise<DirectMessage> {
    const data = await authFetch<{ message: DirectMessage }>(
      `/v1/messages/${encodeURIComponent(partnerId)}`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
    return data.message;
  },

  async getAchievements(): Promise<UserAchievement[]> {
    const data = await authFetch<{ achievements: UserAchievement[] }>('/v1/achievements');
    return data.achievements;
  },

  async getAiCoachHub(): Promise<AiHubResponse> {
    return authFetch<AiHubResponse>('/v1/ai-coach/hub');
  },

  async saveAiCoachProfile(input: Partial<AiCoachProfile>): Promise<AiCoachProfile | null> {
    const data = await authFetch<{ coachProfile: AiCoachProfile | null }>(
      '/v1/ai-coach/profile',
      {
        method: 'PUT',
        body: JSON.stringify(input),
      }
    );
    return data.coachProfile;
  },

  async addAiScheduleItem(input: {
    title: string;
    subtitle?: string;
    category?: string;
    dayLabel?: string;
    scheduledTimeMs?: number;
    durationMinutes?: number;
    exercisesSummary?: string;
  }): Promise<{ id: string }> {
    return authFetch('/v1/ai-coach/schedule', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async toggleAiScheduleItem(id: string, isCompleted: boolean): Promise<void> {
    await authFetch(`/v1/ai-coach/schedule/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ isCompleted }),
    });
  },

  async addAiReminder(input: {
    title: string;
    message?: string;
    category?: string;
    hourOfDay?: number;
    minute?: number;
  }): Promise<{ id: string }> {
    return authFetch('/v1/ai-coach/reminders', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async toggleAiReminder(id: string, isEnabled: boolean): Promise<void> {
    await authFetch(`/v1/ai-coach/reminders/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify({ isEnabled }),
    });
  },

  async submitAiCheckin(input: {
    energyScore: number;
    sorenessScore: number;
    moodLabel: string;
    userNote?: string;
  }): Promise<AiCheckinItem> {
    const data = await authFetch<{ checkin: AiCheckinItem }>('/v1/ai-coach/checkins', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.checkin;
  },

  async refreshAiSummary(): Promise<{ summaryText: string; updatedAt: number }> {
    const data = await authFetch<{ summary: { summaryText: string; updatedAt: number } }>(
      '/v1/ai-coach/summary',
      { method: 'POST' }
    );
    return data.summary;
  },

  async getCoaches(): Promise<CoachSummary[]> {
    const data = await authFetch<{ coaches: CoachSummary[] }>('/v1/coaches');
    return data.coaches;
  },

  async getCoachDetail(id: string): Promise<{
    coach: UserProfile;
    application: Record<string, unknown> | null;
    slots: ConsultationSlot[];
    reviews: Array<Record<string, unknown>>;
    care: CoachClientCare | null;
    assignment: Record<string, unknown> | null;
  }> {
    return authFetch(`/v1/coaches/${encodeURIComponent(id)}`);
  },

  async requestCoach(coachId: string, details: string): Promise<{ id: string }> {
    return authFetch(`/v1/coaches/${encodeURIComponent(coachId)}/request`, {
      method: 'POST',
      body: JSON.stringify({ details }),
    });
  },

  async bookConsultationSlot(
    coachId: string,
    slotId: string,
    focus: string
  ): Promise<void> {
    await authFetch(
      `/v1/coaches/${encodeURIComponent(coachId)}/slots/${encodeURIComponent(slotId)}/book`,
      {
        method: 'POST',
        body: JSON.stringify({ focus }),
      }
    );
  },

  async submitCoachReview(coachId: string, stars: number, body: string): Promise<void> {
    await authFetch(`/v1/coaches/${encodeURIComponent(coachId)}/review`, {
      method: 'POST',
      body: JSON.stringify({ stars, body }),
    });
  },

  async applyAsCoach(input: {
    fullName: string;
    email: string;
    phoneNumber: string;
    cityLocation: string;
    specialization: string;
    experienceYears: string;
    certificationName: string;
    certificationUrl?: string;
    monthlyFee: string;
    experience?: string;
  }): Promise<{ id: string }> {
    return authFetch('/v1/coach-applications', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  async getCoachPortalOverview(): Promise<CoachPortalOverview> {
    return authFetch<CoachPortalOverview>('/v1/coach-portal/overview');
  },

  async respondCoachRequest(requestId: string, accept: boolean): Promise<void> {
    await authFetch(
      `/v1/coach-portal/requests/${encodeURIComponent(requestId)}/respond`,
      {
        method: 'POST',
        body: JSON.stringify({ accept }),
      }
    );
  },

  async createCoachSlot(startMs: number, focus: string): Promise<void> {
    await authFetch('/v1/coach-portal/slots', {
      method: 'POST',
      body: JSON.stringify({ startMs, focus }),
    });
  },

  async getConsultationSharedProfile(slotId: string): Promise<string> {
    const data = await authFetch<{ profileText: string }>(`/v1/coach-portal/slots/${encodeURIComponent(slotId)}/shared-profile`);
    return data.profileText;
  },

  async respondConsultation(slotId: string, accept: boolean): Promise<void> {
    await authFetch(`/v1/coach-portal/slots/${encodeURIComponent(slotId)}/respond`, {
      method: 'POST',
      body: JSON.stringify({ accept }),
    });
  },

  async getCoachClientCare(memberId: string): Promise<{
    care: CoachClientCare | null;
    notes: Array<{ id: string; note: string; created_at: number }>;
  }> {
    return authFetch(`/v1/coach-portal/clients/${encodeURIComponent(memberId)}/care`);
  },

  async saveCoachClientCare(
    memberId: string,
    input: {
      summary: string;
      training: string;
      nutrition: string;
      periodDays: number;
      publish: boolean;
    }
  ): Promise<void> {
    await authFetch(`/v1/coach-portal/clients/${encodeURIComponent(memberId)}/care`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  async addCoachClientNote(memberId: string, note: string): Promise<void> {
    await authFetch(`/v1/coach-portal/clients/${encodeURIComponent(memberId)}/notes`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    });
  },

  async requestCoachWithdrawal(amountInr: number, requestId: string): Promise<void> {
    await authFetch('/v1/coach-portal/withdraw', {
      method: 'POST',
      body: JSON.stringify({ amountInr, requestId }),
    });
  },

  async getShopCatalog(): Promise<{ categories: ShopCategory[]; products: ShopProduct[] }> {
    return authFetch('/v1/shop/catalog');
  },

  async startLiveStream(title: string): Promise<{ roomName: string; title: string }> {
    return authFetch('/v1/live/start', {
      method: 'POST',
      body: JSON.stringify({ title }),
    });
  },

  async endLiveStream(roomName: string): Promise<void> {
    await authFetch(`/v1/live/${encodeURIComponent(roomName)}/end`, { method: 'POST' });
  },

  async heartbeatLiveStream(roomName: string): Promise<{
    stream: LiveStreamSummary | null;
    viewers: Array<{ userId: string; userName: string; userPhotoUrl?: string }>;
  }> {
    return authFetch(`/v1/live/${encodeURIComponent(roomName)}/heartbeat`, {
      method: 'POST',
    });
  },

  async getLiveKitToken(roomName: string, isHost: boolean): Promise<{ token?: string; url?: string; [k: string]: unknown }> {
    return authFetch('/v1/live/token', {
      method: 'POST',
      body: JSON.stringify({ roomName, isHost }),
    });
  },

  async registerDeviceToken(token: string): Promise<void> {
    await authFetch('/v1/device-token', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  async deleteStory(id: string): Promise<void> {
    await authFetch(`/v1/stories/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async deleteWorkout(id: string): Promise<void> {
    await authFetch(`/v1/workouts/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  async parseWorkoutText(text: string): Promise<{
    title: string;
    durationMinutes: number;
    exercises: Array<{ exerciseName: string; sets: Array<{ reps: number; weight: number }> }>;
  }> {
    const data = await authFetch<{
      workout: {
        title: string;
        durationMinutes: number;
        exercises: Array<{ exerciseName: string; sets: Array<{ reps: number; weight: number }> }>;
      };
    }>('/v1/ai-coach/parse-workout', {
      method: 'POST',
      body: JSON.stringify({ text }),
    });
    return data.workout;
  },

  async getUpcomingConsultations(): Promise<ConsultationSlot[]> {
    const data = await authFetch<{ consultations: Array<ConsultationSlot & { coachName?: string; coachUsername?: string; coachPhoto?: string }> }>(
      '/v1/consultations/upcoming'
    );
    return data.consultations;
  },

  async updateCoachProfile(input: {
    specialization: string;
    cityLocation: string;
    monthlyFee: string;
    experienceYears: string;
  }): Promise<void> {
    await authFetch('/v1/coach-portal/profile', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  async askAiCoach(
    message: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>
  ): Promise<string> {
    const data = await authFetch<{ reply: string }>('/v1/ai-coach/chat', {
      method: 'POST',
      body: JSON.stringify({ message, history }),
    });
    return data.reply;
  },
};
