/**
 * Core Beyounge TypeScript domain models (mirrored from Android Models.kt & MySqlRepository).
 */

export const DEFAULT_MALE_AVATAR =
  'https://s3.htknetwork.in/f/1794398275132_Malegymnas_89';
export const DEFAULT_FEMALE_AVATAR =
  'https://s3.htknetwork.in/f/1794398273724_Femalegymn_79';

export interface UserProfile {
  uid: string;
  firebaseUid: string;
  username: string;
  displayName: string;
  email: string;
  photoUrl: string;
  dob: string;
  gender: string;
  height: number;
  weight: number;
  fitnessGoal: string;
  isOnboarded: boolean;
  isAdmin: boolean;
  isVerified: boolean;
  bio: string;
  bioLink: string;
  followerCount: number;
  createdAt: number;
  isPrivateAccount: boolean;
  isDiscoverable: boolean;
  showActivityStatus: boolean;
  autoShareWorkouts: boolean;
  dmAudience: string;
  role: 'member' | 'coach' | string;
  dailyWaterTarget: number;
  dailyCaloriesTarget: number;
  dailyStepsTarget: number;
  dailyProteinTarget: number;
  waterReminderInterval?: number;
  caloriesReminderInterval?: number;
  stepsReminderInterval?: number;
  proteinReminderInterval?: number;
  doNotDisturbSleep: boolean;
  voiceRemindersEnabled: boolean;
  fitnessScore: number;
  fitness_score?: number;
  currentStreak?: number;
  scoreUpdatedAt: number;
  phoneNumber: string;
  allowContactDiscovery: boolean;
  hasPasswordSet?: boolean;
}

export interface DailyMetricsSummary {
  dateKey: string;
  steps: number;
  caloriesBurned: number;
  activeMinutes: number;
  standHours: number;
  waterMl: number;
  caloriesIntake: number;
  proteinGrams: number;
}

export interface NutritionLog {
  id: string;
  userId: string;
  type: 'water' | 'food' | 'calories';
  name: string;
  amountMl: number;
  calories: number;
  protein: number;
  fat: number;
  carbohydrates: number;
  fiber: number;
  timestamp: number;
}

export interface WorkoutSet {
  reps: number;
  weight: number;
  isCompleted: boolean;
}

export interface WorkoutExerciseLog {
  exerciseName: string;
  sets: WorkoutSet[];
}

export interface WorkoutLog {
  id: string;
  userId: string;
  title: string;
  durationSeconds: number;
  timestamp: number;
  exercises: WorkoutExerciseLog[];
}

export interface ExerciseDefinition {
  name: string;
  category: string;
  isCustom?: boolean;
  videoUrl?: string | null;
  iconUrl?: string | null;
  coverImageUrl?: string | null;
  imageUrl?: string | null;
  type?: string;
  description?: string | null;
}

export interface DashboardTodayResponse {
  dateKey: string;
  summary: DailyMetricsSummary;
  nutritionLogs: NutritionLog[];
  workouts: WorkoutLog[];
}

export interface FoodItem {
  name: string;
  calories: number;
  serving_size: string;
  protein: number;
  fat: number;
  carbohydrates: number;
  fiber: number;
}

export interface ActivityRecord {
  id: string;
  userId: string;
  eventType: string;
  timestamp: number;
  metadataObj: Record<string, unknown>;
}

export interface WorkoutTemplate {
  id: string;
  userId: string;
  title: string;
  description: string;
  exercises: string[];
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  coverUrl: string;
  streamUrl: string;
  duration: number;
}

export interface PublicUserResponse {
  profile: UserProfile;
  stats: {
    followers: number;
    following: number;
    posts: number;
  };
  relationship: {
    isFollowing: boolean;
    isRequested: boolean;
    isBlocked: boolean;
  };
}

export interface UserIntegration {
  provider: string;
  connected: boolean | number;
  accountName: string;
  lastSyncTime: number;
}

export interface PostItem {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  authorPhoto: string;
  authorVerified: boolean;
  authorRole: string;
  content: string;
  imageUrl: string;
  videoUrl: string;
  coverImageUrl: string;
  postType: 'post' | 'reel' | string;
  privacy: 'public' | 'followers' | 'private' | string;
  tags: string;
  commentsEnabled: boolean;
  musicTrackId?: string | null;
  musicTrackTitle?: string | null;
  musicTrackArtist?: string | null;
  musicTrackUrl?: string | null;
  musicTrackCoverUrl?: string | null;
  timestamp: number;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  isLiked: boolean;
  isSaved: boolean;
  isFollowedByMe?: boolean;
  isFollowRequestedByMe?: boolean;
}

export interface PostComment {
  id: string | number;
  postId: string;
  userId: string;
  content: string;
  timestamp: number;
  username?: string;
  displayName?: string;
  authorPhoto?: string;
}

export interface StoryItem {
  id: string | number;
  userId: string;
  mediaUrl: string;
  mediaType: 'image' | 'video' | string;
  caption?: string;
  timestamp: number;
  username?: string;
  displayName?: string;
  authorPhoto?: string;
  isViewed?: boolean | number;
  musicTrackId?: string | null;
  musicTrackTitle?: string | null;
  musicTrackArtist?: string | null;
  musicTrackUrl?: string | null;
  musicTrackCoverUrl?: string | null;
  workoutStickerJson?: string | null;
}

export interface LiveStreamSummary {
  roomName: string;
  hostId: string;
  hostName?: string;
  hostPhoto?: string;
  title?: string;
  category?: string;
  viewerCount?: number;
  isActive?: boolean | number;
  createdAt?: number;
}

export interface ConversationSummary {
  partnerId: string;
  partner: UserProfile | null;
  lastMessage: string;
  timestamp: number;
  unreadCount?: number;
}

export interface DirectMessage {
  id: string | number;
  senderId: string;
  receiverId: string;
  content: string;
  timestamp: number;
  mediaUrl?: string | null;
}

export interface UserAchievement {
  id: string | number;
  userId: string;
  achievementKey?: string;
  title?: string;
  description?: string;
  xpReward?: number;
  isUnlocked?: boolean | number;
  unlockedAt?: number;
}

export interface AiCoachProfile {
  userId: string;
  isEnrolled: boolean | number;
  coachName: string;
  coachPersona: string;
  avatarPreset: string;
  primaryGoal: string;
  workoutEnvironment: string;
  sessionDurationMinutes: number;
  selectedDaysCsv: string;
  preferredTimeSlot: string;
  preferredHour: number;
  preferredMinute: number;
  calendarSyncEnabled: boolean | number;
  notificationsEnabled: boolean | number;
}

export interface AiScheduleItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  dayLabel: string;
  scheduledTimeMs: number;
  durationMinutes: number;
  exercisesSummary: string;
  isCompleted: boolean | number;
  calendarEventId?: number | null;
}

export interface AiReminderItem {
  id: string;
  title: string;
  message: string;
  category: string;
  hourOfDay: number;
  minute: number;
  repeatDaysCsv: string;
  isEnabled: boolean | number;
}

export interface AiCheckinItem {
  id: string;
  energyScore: number;
  sorenessScore: number;
  moodLabel: string;
  userNote: string;
  coachFeedback: string;
  timestamp: number;
}

export interface AiHubResponse {
  coachProfile: AiCoachProfile | null;
  schedule: AiScheduleItem[];
  reminders: AiReminderItem[];
  checkins: AiCheckinItem[];
  messages: Array<{
    id: string;
    sender: 'user' | 'assistant' | string;
    messageText: string;
    timestamp: number;
  }>;
  summary: { summaryText: string; updatedAt: number } | null;
}

export interface CoachSummary extends UserProfile {
  avgRating: number;
  reviewCount: number;
  specialization?: string;
}

export interface ConsultationSlot {
  id: string;
  coach_id: string;
  start_ms: number;
  member_id?: string | null;
  status: 'OPEN' | 'BOOKED' | string;
  focus?: string;
  memberUsername?: string;
  memberName?: string;
}

export interface CoachClientCare {
  coach_id: string;
  member_id: string;
  summary: string;
  training: string;
  nutrition: string;
  published_training: string;
  published_nutrition: string;
  period_days: number;
  published_at: number;
  revision: number;
}

export interface ShopCategory {
  id: string;
  name: string;
  imageUrl?: string;
  sortOrder?: number;
}

export interface ShopProduct {
  id: string;
  categoryId: string;
  brand?: string;
  name: string;
  price: number | string;
  imageUrl?: string;
  description?: string;
  inStock: boolean | number;
}

export interface CoachPortalOverview {
  requests: Array<{
    id: string;
    userId: string;
    details: string;
    status: string;
    createdAt: number;
    username?: string;
    displayName?: string;
    memberPhoto?: string;
  }>;
  clients: Array<{
    id: string;
    memberId: string;
    coachId: string;
    assignedAt: number;
    status: string;
    username?: string;
    displayName?: string;
    memberPhoto?: string;
    fitnessGoal?: string;
    fitness_score?: number;
  }>;
  slots: ConsultationSlot[];
  walletAvailablePaise: number;
  withdrawals: Array<{
    id: string;
    amount_paise: number;
    status: string;
    created_at: string;
  }>;
}

export function getEffectiveAvatar(profile?: Partial<UserProfile> | null): string {
  if (profile?.photoUrl && profile.photoUrl.trim().length > 0) {
    return profile.photoUrl;
  }
  return profile?.gender?.toLowerCase() === 'female'
    ? DEFAULT_FEMALE_AVATAR
    : DEFAULT_MALE_AVATAR;
}
