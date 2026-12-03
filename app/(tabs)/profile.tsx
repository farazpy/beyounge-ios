import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/state/AuthContext';
import { useFitness } from '../../src/state/FitnessContext';
import { useAppMode } from '../../src/state/ModeContext';
import { useToast } from '../../src/state/ToastContext';
import { LiveApi } from '../../src/services/apiClient';
import { DraftsStorage, PostDraft } from '../../src/services/draftsStorage';
import { withReadTimeout } from '../../src/utils/withReadTimeout';
import { pickAndUploadImage } from '../../src/services/mediaUpload';
import {
  DEFAULT_FEMALE_AVATAR,
  DEFAULT_MALE_AVATAR,
  getEffectiveAvatar,
  PostItem,
  StoryItem,
} from '../../src/types/models';
import { Palette, SemanticMetrics } from '../../src/theme/colors';
import { GlassCard } from '../../src/components/GlassCard';
import { SectionDestination, SectionNavigation } from '../../src/components/SectionNavigation';
import { MuscleDistributionChartCard } from '../../src/components/MuscleDistributionChartCard';
import { GoalReminderCenterSheet } from '../../src/components/GoalReminderCenterSheet';

type DiscoverProfileTab = 'POSTS' | 'REELS' | 'DRAFTS' | 'SAVED' | 'ROSTER';
type FitMeProfileTab = 'ATHLETES' | 'ANALYTICS' | 'VITALS' | 'RECORDS';
type ProfileTabKey = DiscoverProfileTab | FitMeProfileTab;

function getRankMeta(score: number, workoutsCount: number) {
  const effective = Math.max(score, workoutsCount * 15);
  if (effective >= 850) return { title: 'Apex Legend', next: 'Max Tier', progress: 1, icon: 'trophy' as const };
  if (effective >= 500) return { title: 'Vanguard Pro', next: 'Apex Legend (850)', progress: (effective - 500) / 350, icon: 'flash' as const };
  if (effective >= 250) return { title: 'Contender', next: 'Vanguard Pro (500)', progress: (effective - 250) / 250, icon: 'flame' as const };
  return { title: 'Rising Athlete', next: 'Contender (250)', progress: Math.min(1, effective / 250), icon: 'medal' as const };
}

function getBmiCategory(bmiNum: number): { label: string; color: string } {
  if (!bmiNum || Number.isNaN(bmiNum)) return { label: 'Add Height/Weight', color: Palette.blue };
  if (bmiNum < 18.5) return { label: 'Underweight', color: Palette.blue };
  if (bmiNum < 25) return { label: 'Optimal Range', color: Palette.emerald };
  if (bmiNum < 30) return { label: 'Athletic / Heavy', color: Palette.orange };
  return { label: 'High BMI', color: Palette.red };
}

export default function ProfileScreen() {
  const { user } = useAuth();
  return <ProfileScreenContent key={user?.uid || 'signed-out'} />;
}

function ProfileScreenContent() {
  const { colors, isDark } = useTheme();
  const { user, profile, updateUserProfile } = useAuth();
  const { workouts, exercises, summary, refreshAll } = useFitness();
  const { appMode } = useAppMode();
  const { showToast } = useToast();
  const router = useRouter();

  const isDiscoverMode = appMode === 'DISCOVER';
  const isCoach = (profile?.role || '').toLowerCase() === 'coach';
  const accentColor = isDiscoverMode ? Palette.emerald : Palette.secondary;

  const [activeTab, setActiveTab] = useState<ProfileTabKey>(
    isDiscoverMode ? 'POSTS' : isCoach ? 'ATHLETES' : 'ANALYTICS'
  );
  const [stats, setStats] = useState({ followers: 0, following: 0, posts: 0 });
  const [myPosts, setMyPosts] = useState<PostItem[]>([]);
  const [savedPosts, setSavedPosts] = useState<PostItem[]>([]);
  const [drafts, setDrafts] = useState<PostDraft[]>([]);
  const [draftsError, setDraftsError] = useState(false);
  const [myStories, setMyStories] = useState<StoryItem[]>([]);
  const [coachAthletesCount, setCoachAthletesCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [profileLoadError, setProfileLoadError] = useState(false);
  const profileRequest = useRef(0);
  const unsavePending = useRef(new Set<string>());
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [goalSheetOpen, setGoalSheetOpen] = useState(false);

  // Sync default selected tab when switching between Discover and FitMe modes
  useEffect(() => {
    // A mode/role change must replace the now-invalid profile tab selection.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveTab(isDiscoverMode ? 'POSTS' : isCoach ? 'ATHLETES' : 'ANALYTICS');
  }, [isDiscoverMode, isCoach]);

  const loadProfileData = useCallback(async (isRefresh = false) => {
    if (!profile?.uid || !user?.uid) return;
    const uid = profile.uid;
    const current = ++profileRequest.current;
    if (isRefresh) setRefreshing(true);
    try {
      const [pubRes, postsRes, savedRes, storiesRes, draftsList] = await Promise.allSettled([
        withReadTimeout(LiveApi.getPublicUserProfile(uid)),
        withReadTimeout(LiveApi.getPostsFeed({ userId: uid, limit: 50 })),
        withReadTimeout(LiveApi.getSavedPosts()),
        withReadTimeout(LiveApi.getStories()),
        withReadTimeout(DraftsStorage.list(user.uid)),
      ]);
      if (current !== profileRequest.current) return;
      if (pubRes.status === 'fulfilled') setStats(pubRes.value.stats);
      if (postsRes.status === 'fulfilled') setMyPosts(postsRes.value);
      if (savedRes.status === 'fulfilled') setSavedPosts(savedRes.value);
      if (storiesRes.status === 'fulfilled') setMyStories(storiesRes.value.filter((s) => s.userId === uid));
      if (draftsList.status === 'fulfilled') { setDrafts(draftsList.value); setDraftsError(false); }
      else setDraftsError(true);
      setProfileLoadError([pubRes, postsRes, savedRes, storiesRes, draftsList].some((result) => result.status === 'rejected'));

      if (isCoach) {
        LiveApi.getCoachPortalOverview()
          .then((ov) => { if (current === profileRequest.current) setCoachAthletesCount(ov.clients.length); })
          .catch(() => {});
      }
      if (isRefresh) {
        await refreshAll().catch(() => {});
      }
    } finally {
      if (current === profileRequest.current) setRefreshing(false);
    }
  }, [profile?.uid, user?.uid, isCoach, refreshAll]);

  useFocusEffect(
    useCallback(() => {
      void loadProfileData(false);
      return () => { profileRequest.current += 1; };
    }, [loadProfileData])
  );

  const standardPosts = useMemo(
    () => myPosts.filter((p) => (p.postType || 'post') !== 'reel'),
    [myPosts]
  );
  const reelPosts = useMemo(
    () => myPosts.filter((p) => (p.postType || 'post') === 'reel' || (!!p.videoUrl && !p.imageUrl)),
    [myPosts]
  );

  const tabs: SectionDestination[] = useMemo(() => {
    if (isDiscoverMode) {
      const base: SectionDestination[] = [
        { key: 'POSTS', title: 'Posts', icon: 'grid-outline', count: standardPosts.length },
        { key: 'REELS', title: 'Reels', icon: 'film-outline', count: reelPosts.length },
        { key: 'DRAFTS', title: 'Drafts', icon: 'document-text-outline', count: drafts.length },
        { key: 'SAVED', title: 'Saved', icon: 'bookmark-outline', count: savedPosts.length },
      ];
      if (isCoach) {
        base.push({ key: 'ROSTER', title: 'Roster', icon: 'people-outline', count: coachAthletesCount });
      }
      return base;
    }
    const fitTabs: SectionDestination[] = [
      { key: 'ANALYTICS', title: 'Analytics', icon: 'bar-chart-outline' },
      { key: 'VITALS', title: 'Vitals', icon: 'heart-outline' },
      { key: 'RECORDS', title: 'Records', icon: 'trophy-outline' },
    ];
    if (isCoach) {
      fitTabs.unshift({ key: 'ATHLETES', title: 'Athletes', icon: 'people-outline', count: coachAthletesCount });
    }
    return fitTabs;
  }, [isDiscoverMode, isCoach, standardPosts.length, reelPosts.length, drafts.length, savedPosts.length, coachAthletesCount]);

  const handleShareProfile = async () => {
    try {
      await Share.share({
        message: `Check out @${profile?.username || 'athlete'} on Beyounge: https://beyounge.com/${profile?.username || 'athlete'}`,
        title: 'Share Beyounge Profile',
      });
    } catch {
      showToast('Could not open share sheet.', 'error');
    }
  };

  const handleChangeAvatar = () => {
    Alert.alert('Update Profile Photo', 'Choose an option', [
      {
        text: 'Upload from Photo Library',
        onPress: async () => {
          if (uploadingPhoto) return;
          setUploadingPhoto(true);
          try {
            const publicUrl = await pickAndUploadImage({ folder: 'avatars', aspect: [1, 1], maxWidth: 800 });
            if (publicUrl) {
              await updateUserProfile({ photoUrl: publicUrl });
              showToast('Profile photo updated!', 'success');
            }
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Unable to upload photo', 'error');
          } finally {
            setUploadingPhoto(false);
          }
        },
      },
      {
        text: 'Choose AI Avatar Preset',
        onPress: () => setAvatarModalOpen(true),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleOpenBioLink = () => {
    const raw = (profile?.bioLink || '').trim();
    if (!raw) return;
    const url = raw.startsWith('http://') || raw.startsWith('https://') ? raw : `https://${raw}`;
    Linking.openURL(url).catch(() => showToast(raw, 'info'));
  };

  const scoreVal = Math.round(profile?.fitnessScore ?? profile?.fitness_score ?? 0);
  const rank = getRankMeta(scoreVal, workouts.length);
  const memberSince = profile?.createdAt
    ? `Member since ${new Date(Number(profile.createdAt)).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}`
    : '';
  const bmiNum =
    profile?.height && profile?.weight
      ? Number((profile.weight / Math.pow(profile.height / 100, 2)).toFixed(1))
      : 0;
  const bmiMeta = getBmiCategory(bmiNum);
  const chronologicalAge = profile?.dob
    ? Math.max(16, new Date().getFullYear() - new Date(profile.dob).getFullYear())
    : 26;
  const fitnessAge = Math.max(18, Math.round(chronologicalAge - Math.min(6, workouts.length * 0.2)));
  const totalWorkoutMinutes = Math.round(
    workouts.reduce((acc, w) => acc + Number(w.durationSeconds || 0), 0) / 60
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Clean Android-style Profile Header: "Profile" + Share, Goal Center, Settings Gear */}
      <View style={styles.headerBar}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Profile</Text>
        <View style={styles.headerActions}>
          <Pressable
            onPress={handleShareProfile}
            style={[styles.headerBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            accessibilityLabel="Share Profile"
          >
            <Ionicons name="share-social-outline" size={18} color={colors.text} />
          </Pressable>
          <Pressable
            onPress={() => setGoalSheetOpen(true)}
            style={[styles.headerBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            accessibilityLabel="Goals and Reminders"
          >
            <Ionicons name="options-outline" size={18} color={colors.text} />
          </Pressable>
          <Pressable
            onPress={() => router.push('/profile-sub?screen=SETTINGS')}
            style={[styles.headerBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            accessibilityLabel="Settings"
          >
            <Ionicons name="settings-outline" size={19} color={colors.text} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadProfileData(true)}
            tintColor={accentColor}
          />
        }
      >
        {profileLoadError && <Pressable accessibilityRole="button" onPress={() => { void loadProfileData(true); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Some profile information could not be refreshed. Tap to retry.</Text>
        </Pressable>}
        {/* Mode-Aware Executive Hero Card (Android RefinedProfileHeroCard parity) */}
        <GlassCard style={styles.heroCard}>
          <View style={styles.heroTopRow}>
            <Pressable
              onPress={
                myStories.length > 0
                  ? () => router.push({ pathname: '/user/[uid]', params: { uid: profile?.uid || '' } })
                  : handleChangeAvatar
              }
              style={styles.sqAvatarWrap}
            >
              <LinearGradient
                colors={
                  myStories.length > 0
                    ? [Palette.emerald, '#6366F1', '#EC4899']
                    : ['#6366F1', '#A855F7', '#EC4899']
                }
                style={styles.sqAvatarFrame}
              >
                <View style={[styles.sqAvatarInner, { backgroundColor: isDark ? '#1E1B2E' : '#F3E8FF' }]}>
                  <Image source={{ uri: getEffectiveAvatar(profile) }} style={styles.sqAvatarImg} />
                </View>
              </LinearGradient>
              <Pressable onPress={handleChangeAvatar} style={styles.editBadge}>
                <Ionicons name={uploadingPhoto ? 'hourglass' : 'pencil'} size={10} color="#FFF" />
              </Pressable>
            </Pressable>

            <View style={{ flex: 1, gap: 3 }}>
              <View style={styles.nameRow}>
                <Text numberOfLines={1} style={[styles.displayName, { color: colors.text }]}>
                  {profile?.displayName || profile?.username || 'Athlete'}
                </Text>
                {profile?.isVerified && (
                  <Ionicons name="checkmark-circle" size={17} color="#2196F3" />
                )}
                {isCoach && (
                  <View style={[styles.coachPill, { backgroundColor: `${Palette.secondary}22` }]}>
                    <Text style={[styles.coachPillText, { color: Palette.secondary }]}>COACH</Text>
                  </View>
                )}
              </View>

              <View style={styles.handleRankRow}>
                <Text style={[styles.handleText, { color: accentColor }]}>
                  @{profile?.username || 'athlete'}
                </Text>
                <View style={[styles.rankBadge, { backgroundColor: `${accentColor}1C` }]}>
                  <Ionicons name={rank.icon} size={11} color={accentColor} />
                  <Text style={[styles.rankBadgeText, { color: accentColor }]}>{rank.title}</Text>
                </View>
              </View>

              {Boolean(memberSince) && (
                <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '500' }}>
                  {memberSince}
                </Text>
              )}
            </View>
          </View>

          {/* Bio + Clickable Bio Link Pill */}
          {Boolean(profile?.bio?.trim()) ? (
            <Text numberOfLines={2} style={[styles.bioText, { color: colors.text }]}>
              {profile?.bio}
            </Text>
          ) : (
            <Pressable onPress={() => router.push('/profile-sub?screen=EDIT')}>
              <Text style={[styles.bioPlaceholder, { color: colors.textSecondary }]}>
                Tap to add your athletic bio & training focus...
              </Text>
            </Pressable>
          )}

          {Boolean(profile?.bioLink?.trim()) && (
            <Pressable
              onPress={handleOpenBioLink}
              style={[styles.bioLinkPill, { backgroundColor: `${accentColor}18` }]}
            >
              <Ionicons name="link" size={13} color={accentColor} />
              <Text numberOfLines={1} style={[styles.bioLinkText, { color: accentColor }]}>
                {profile?.bioLink}
              </Text>
            </Pressable>
          )}

          {/* Separated 3-Column Stats Bar with Vertical Dividers */}
          <View
            style={[
              styles.statsCard,
              {
                backgroundColor: isDark ? 'rgba(30,41,59,0.55)' : 'rgba(255,255,255,0.8)',
                borderColor: colors.border,
              },
            ]}
          >
            <StatCol label="Posts" value={myPosts.length || stats.posts} />
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <StatCol
              label="Followers"
              value={stats.followers}
              onPress={() => router.push('/profile-sub?screen=FOLLOWS&initialTab=followers')}
            />
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <StatCol
              label="Following"
              value={stats.following}
              onPress={() => router.push('/profile-sub?screen=FOLLOWS&initialTab=following')}
            />
          </View>

          {/* Executive Action Row: Edit Profile + History + Studio (if coach or >=3 posts) */}
          <View style={styles.btnGrid}>
            <Pressable
              onPress={() => router.push('/profile-sub?screen=EDIT')}
              style={[styles.primaryActionBtn, { backgroundColor: accentColor }]}
            >
              <Ionicons name="create-outline" size={15} color="#FFF" />
              <Text style={styles.primaryActionText}>Edit Profile</Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/workout-history')}
              style={[styles.outlineActionBtn, { borderColor: `${accentColor}77` }]}
            >
              <Ionicons name="time-outline" size={15} color={accentColor} />
              <Text style={[styles.outlineActionText, { color: accentColor }]}>History</Text>
            </Pressable>
            {(isCoach || myPosts.length >= 3) && (
              <Pressable
                onPress={() => router.push(isCoach ? '/(tabs)/coach' : '/achievements')}
                style={[styles.outlineActionBtn, { borderColor: '#A855F780' }]}
              >
                <Ionicons name="sparkles-outline" size={15} color="#A855F7" />
                <Text style={[styles.outlineActionText, { color: '#A855F7' }]}>Studio</Text>
              </Pressable>
            )}
          </View>
        </GlassCard>

        {/* Mode-Aware Section Tabs */}
        <SectionNavigation
          sections={tabs}
          selectedKey={activeTab}
          onSelect={(k) => setActiveTab(k as ProfileTabKey)}
          accentColor={accentColor}
        />

        {/* ==================== DISCOVER PROFILE TABS ==================== */}
        {isDiscoverMode && activeTab === 'POSTS' && (
          <GlassCard style={{ gap: 10 }}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Posts ({standardPosts.length})
              </Text>
              <Pressable
                onPress={() => router.push({ pathname: '/new-post', params: { mode: 'post' } })}
                style={[styles.miniPillBtn, { backgroundColor: `${Palette.emerald}1C` }]}
              >
                <Ionicons name="add" size={15} color={Palette.emerald} />
                <Text style={{ color: Palette.emerald, fontWeight: '700', fontSize: 12 }}>New Post</Text>
              </Pressable>
            </View>
            {standardPosts.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="images-outline" size={30} color={colors.textTertiary} />
                <Text style={{ color: colors.textSecondary, fontSize: 13, textAlign: 'center' }}>
                  Share training updates, meals, or PR milestones with the community.
                </Text>
              </View>
            ) : (
              <View style={styles.mediaGrid}>
                {standardPosts.map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => router.push({ pathname: '/post/[id]', params: { id: p.id } })}
                    style={[styles.gridTile, { backgroundColor: colors.fill, borderColor: colors.border }]}
                  >
                    {p.imageUrl ? (
                      <Image source={{ uri: p.imageUrl }} style={styles.gridImg} />
                    ) : (
                      <Text numberOfLines={4} style={[styles.gridCaption, { color: colors.text }]}>
                        {p.content}
                      </Text>
                    )}
                  </Pressable>
                ))}
              </View>
            )}
          </GlassCard>
        )}

        {isDiscoverMode && activeTab === 'REELS' && (
          <GlassCard style={{ gap: 10 }}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Reels ({reelPosts.length})
              </Text>
              <Pressable
                onPress={() => router.push({ pathname: '/new-post', params: { mode: 'reel' } })}
                style={[styles.miniPillBtn, { backgroundColor: `${Palette.emerald}1C` }]}
              >
                <Ionicons name="videocam-outline" size={14} color={Palette.emerald} />
                <Text style={{ color: Palette.emerald, fontWeight: '700', fontSize: 12 }}>New Reel</Text>
              </Pressable>
            </View>
            {reelPosts.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="film-outline" size={30} color={colors.textTertiary} />
                <Text style={{ color: colors.textSecondary, fontSize: 13, textAlign: 'center' }}>
                  No reels posted yet. Capture a clip from your session!
                </Text>
              </View>
            ) : (
              <View style={styles.mediaGrid}>
                {reelPosts.map((r) => (
                  <Pressable
                    key={r.id}
                    onPress={() => router.push({ pathname: '/post/[id]', params: { id: r.id } })}
                    style={[styles.reelTile, { backgroundColor: '#0D0D14', borderColor: colors.border }]}
                  >
                    {(r.coverImageUrl || r.imageUrl) ? (
                      <Image source={{ uri: r.coverImageUrl || r.imageUrl }} style={styles.gridImg} />
                    ) : null}
                    <View style={styles.reelBadge}>
                      <Ionicons name="play" size={14} color="#FFF" />
                      <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '700' }}>
                        {r.likeCount}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </GlassCard>
        )}

        {isDiscoverMode && activeTab === 'DRAFTS' && (
          <GlassCard style={{ gap: 10 }}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Saved Drafts ({drafts.length})
            </Text>
            {draftsError && <Pressable accessibilityRole="button" onPress={() => { void loadProfileData(true); }}><Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary, paddingVertical: 10 }}>Could not load saved drafts. Tap to retry.</Text></Pressable>}
            {drafts.length === 0 && !draftsError ? (
              <View style={styles.emptyBox}>
                <Ionicons name="document-text-outline" size={30} color={colors.textTertiary} />
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 14 }}>
                  No saved drafts
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12.5, textAlign: 'center' }}>
                  Drafts you save while creating posts will wait here until you publish them.
                </Text>
              </View>
            ) : (
              drafts.map((d) => (
                <View key={d.id} style={[styles.draftCard, { borderColor: colors.border, backgroundColor: colors.fill }]}>
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={{ color: accentColor, fontSize: 10.5, fontWeight: '800' }}>
                      {d.mode.toUpperCase()} DRAFT
                    </Text>
                    <Text numberOfLines={2} style={{ color: colors.text, fontSize: 13.5, fontWeight: '600' }}>
                      {d.content || 'Untitled media draft'}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <Pressable
                      onPress={() =>
                        router.push({ pathname: '/new-post', params: { draftId: d.id, mode: d.mode } })
                      }
                      style={[styles.draftAction, { backgroundColor: accentColor }]}
                    >
                      <Text style={{ color: '#FFF', fontSize: 11.5, fontWeight: '700' }}>Edit</Text>
                    </Pressable>
                    <Pressable
                      onPress={async () => {
                        if (!user?.uid) return;
                        try {
                          await DraftsStorage.remove(user.uid, d.id);
                          setDrafts((prev) => prev.filter((x) => x.id !== d.id));
                        } catch {
                          showToast('Could not remove draft. Please try again.', 'error');
                        }
                        showToast('Draft deleted.', 'info');
                      }}
                      style={[styles.draftAction, { backgroundColor: `${Palette.red}20` }]}
                    >
                      <Ionicons name="trash-outline" size={14} color={Palette.red} />
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </GlassCard>
        )}

        {isDiscoverMode && activeTab === 'SAVED' && (
          <GlassCard style={{ gap: 10 }}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Saved Bookmarks ({savedPosts.length})
            </Text>
            {savedPosts.length === 0 ? (
              <View style={styles.emptyBox}>
                <Ionicons name="bookmark-outline" size={30} color={colors.textTertiary} />
                <Text style={{ color: colors.textSecondary, fontSize: 13, textAlign: 'center' }}>
                  Tap the bookmark icon on any feed post or reel to save it here.
                </Text>
              </View>
            ) : (
              <View style={styles.mediaGrid}>
                {savedPosts.map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => router.push({ pathname: '/post/[id]', params: { id: p.id } })}
                    style={[styles.gridTile, { backgroundColor: colors.fill, borderColor: colors.border }]}
                  >
                    {p.imageUrl ? (
                      <Image source={{ uri: p.imageUrl }} style={styles.gridImg} />
                    ) : (
                      <Text numberOfLines={4} style={[styles.gridCaption, { color: colors.text }]}>
                        {p.content}
                      </Text>
                    )}
                    <Pressable
                      onPress={async (event) => {
                        event.stopPropagation();
                        const key = String(p.id);
                        if (unsavePending.current.has(key)) return;
                        unsavePending.current.add(key);
                        try {
                          await LiveApi.setPostSave(p.id, false);
                          setSavedPosts((prev) => prev.filter((x) => x.id !== p.id));
                          showToast('Removed from Saved', 'info');
                        } catch {
                          showToast('Could not remove bookmark. Please try again.', 'error');
                        } finally {
                          unsavePending.current.delete(key);
                        }
                      }}
                      accessibilityRole="button"
                      accessibilityLabel="Remove bookmark"
                      style={styles.unsaveBtn}
                    >
                      <Ionicons name="bookmark" size={13} color={Palette.emerald} />
                    </Pressable>
                  </Pressable>
                ))}
              </View>
            )}
          </GlassCard>
        )}

        {(activeTab === 'ROSTER' || activeTab === 'ATHLETES') && (
          <GlassCard style={{ gap: 10 }}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Coaching Roster ({coachAthletesCount})
            </Text>
            <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
              Review assigned athletes, nutrition plans, and live check-ins in your Coaching Portal.
            </Text>
            <Pressable
              onPress={() => router.push('/(tabs)/diet')}
              style={[styles.primaryActionBtn, { backgroundColor: Palette.secondary, marginTop: 4 }]}
            >
              <Ionicons name="people" size={16} color="#FFF" />
              <Text style={styles.primaryActionText}>Open Athlete Roster</Text>
            </Pressable>
          </GlassCard>
        )}

        {/* ==================== FITME PROFILE TABS ==================== */}
        {!isDiscoverMode && activeTab === 'ANALYTICS' && (
          <View style={{ gap: 12 }}>
            {/* Current Athletic Rank Card */}
            <GlassCard style={{ gap: 10 }}>
              <View style={styles.sectionHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={[styles.rankCircle, { backgroundColor: `${Palette.secondary}22` }]}>
                    <Ionicons name={rank.icon} size={18} color={Palette.secondary} />
                  </View>
                  <View>
                    <Text style={{ color: colors.textSecondary, fontSize: 11, fontWeight: '700' }}>
                      ATHLETIC TIER
                    </Text>
                    <Text style={{ color: colors.text, fontSize: 17, fontWeight: '800' }}>
                      {rank.title}
                    </Text>
                  </View>
                </View>
                <Text style={{ color: Palette.secondary, fontSize: 20, fontWeight: '900' }}>
                  {scoreVal || '—'} <Text style={{ fontSize: 11 }}>pts</Text>
                </Text>
              </View>
              <View style={[styles.track, { backgroundColor: colors.fill }]}>
                <View
                  style={[
                    styles.fill,
                    {
                      width: `${Math.max(8, Math.round(rank.progress * 100))}%`,
                      backgroundColor: Palette.secondary,
                    },
                  ]}
                />
              </View>
              <Text style={{ color: colors.textSecondary, fontSize: 11.5 }}>
                Next tier: {rank.next}
              </Text>
            </GlassCard>

            <MuscleDistributionChartCard workouts={workouts} exercises={exercises} />
          </View>
        )}

        {!isDiscoverMode && activeTab === 'VITALS' && (
          <View style={{ gap: 12 }}>
            <GlassCard style={{ gap: 12 }}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Body Composition & Vitals
              </Text>
              <View style={styles.bentoGrid}>
                <BentoTile
                  label="Fitness Age"
                  val={`${fitnessAge} yrs`}
                  sub={`Bio age ${chronologicalAge}`}
                  accent={Palette.emerald}
                />
                <BentoTile
                  label="BMI Score"
                  val={bmiNum ? String(bmiNum) : '—'}
                  sub={bmiMeta.label}
                  accent={bmiMeta.color}
                />
                <BentoTile
                  label="Height"
                  val={`${profile?.height || 0} cm`}
                  sub="Recorded"
                  accent={Palette.blue}
                />
                <BentoTile
                  label="Weight"
                  val={`${profile?.weight || 0} kg`}
                  sub={profile?.fitnessGoal || 'Active Goal'}
                  accent={Palette.secondary}
                />
              </View>
            </GlassCard>

            <GlassCard style={{ gap: 10 }}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Daily Targets</Text>
              <View style={styles.bentoGrid}>
                <BentoTile
                  label="Calories"
                  val={`${summary.caloriesIntake}`}
                  sub={`/ ${profile?.dailyCaloriesTarget ?? 2000} kcal`}
                  accent={SemanticMetrics.warm}
                />
                <BentoTile
                  label="Protein"
                  val={`${summary.proteinGrams}g`}
                  sub={`/ ${profile?.dailyProteinTarget ?? 150}g`}
                  accent={SemanticMetrics.protein}
                />
                <BentoTile
                  label="Hydration"
                  val={`${summary.waterMl}ml`}
                  sub={`/ ${profile?.dailyWaterTarget ?? 2500}ml`}
                  accent={SemanticMetrics.water}
                />
                <BentoTile
                  label="Steps"
                  val={`${summary.steps}`}
                  sub={`/ ${profile?.dailyStepsTarget ?? 10000}`}
                  accent={SemanticMetrics.steps}
                />
              </View>
            </GlassCard>
          </View>
        )}

        {!isDiscoverMode && activeTab === 'RECORDS' && (
          <GlassCard style={{ gap: 12 }}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Streaks & Personal Records
              </Text>
              <Pressable onPress={() => router.push('/achievements')}>
                <Text style={{ color: Palette.secondary, fontSize: 12.5, fontWeight: '700' }}>
                  All Badges →
                </Text>
              </Pressable>
            </View>
            <View style={styles.bentoGrid}>
              <BentoTile
                label="Current Streak"
                val={`${profile?.currentStreak || 0}d`}
                sub="Consecutive active"
                accent={Palette.orange}
              />
              <BentoTile
                label="Total Workouts"
                val={`${workouts.length}`}
                sub="Sessions completed"
                accent={Palette.secondary}
              />
              <BentoTile
                label="Training Time"
                val={`${totalWorkoutMinutes}m`}
                sub="Logged duration"
                accent={Palette.emerald}
              />
              <BentoTile
                label="Peak Score"
                val={`${scoreVal || '—'}`}
                sub={rank.title}
                accent={Palette.blue}
              />
            </View>
          </GlassCard>
        )}
      </ScrollView>

      <GoalReminderCenterSheet visible={goalSheetOpen} onClose={() => setGoalSheetOpen(false)} />

      <Modal
        visible={avatarModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setAvatarModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Select AI Athletic Avatar
            </Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
              {[
                { label: 'Male Pro', url: DEFAULT_MALE_AVATAR },
                { label: 'Female Pro', url: DEFAULT_FEMALE_AVATAR },
              ].map((preset) => (
                <Pressable
                  key={preset.label}
                  onPress={async () => {
                    await updateUserProfile({ photoUrl: preset.url });
                    setAvatarModalOpen(false);
                    showToast('AI avatar applied!', 'success');
                  }}
                  style={{ alignItems: 'center', gap: 6 }}
                >
                  <Image
                    source={{ uri: preset.url }}
                    style={{
                      width: 82,
                      height: 82,
                      borderRadius: 20,
                      borderWidth: 2,
                      borderColor: accentColor,
                    }}
                  />
                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>
                    {preset.label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Pressable onPress={() => setAvatarModalOpen(false)} style={{ paddingVertical: 10, alignItems: 'center' }}>
              <Text style={{ color: colors.textSecondary, fontWeight: '700' }}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function StatCol({
  label,
  value,
  onPress,
}: {
  label: string;
  value: number;
  onPress?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} style={styles.statCol}>
      <Text style={[styles.statVal, { color: colors.text }]}>{value}</Text>
      <Text style={[styles.statLbl, { color: colors.textSecondary }]}>{label}</Text>
    </Pressable>
  );
}

function BentoTile({
  label,
  val,
  sub,
  accent,
}: {
  label: string;
  val: string;
  sub: string;
  accent: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.miniBox, { backgroundColor: colors.fill, borderColor: colors.border }]}>
      <Text style={{ color: accent, fontSize: 11, fontWeight: '800' }}>{label}</Text>
      <Text style={[styles.miniVal, { color: colors.text }]}>{val}</Text>
      <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 11, marginTop: 2 }}>
        {sub}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 10,
  },
  headerTitle: { fontSize: 25, fontWeight: '800', letterSpacing: -0.5 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 16, gap: 14, paddingBottom: 112 },
  heroCard: { padding: 16, gap: 12 },
  heroTopRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  sqAvatarWrap: { width: 66, height: 66, position: 'relative' },
  sqAvatarFrame: { width: 66, height: 66, borderRadius: 18, padding: 2.5 },
  sqAvatarInner: { flex: 1, borderRadius: 15.5, overflow: 'hidden' },
  sqAvatarImg: { width: '100%', height: '100%' },
  editBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#0F172A',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  displayName: { fontSize: 18, fontWeight: '800', flexShrink: 1 },
  coachPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  coachPillText: { fontSize: 9.5, fontWeight: '800' },
  handleRankRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  handleText: { fontSize: 12.5, fontWeight: '700' },
  rankBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  rankBadgeText: { fontSize: 10.5, fontWeight: '800' },
  bioText: { fontSize: 13, lineHeight: 18 },
  bioPlaceholder: { fontSize: 12.5, fontStyle: 'italic' },
  bioLinkPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  bioLinkText: { fontSize: 11.5, fontWeight: '700' },
  statsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 10,
  },
  statDivider: { width: 1, height: 24 },
  statCol: { flex: 1, alignItems: 'center' },
  statVal: { fontSize: 16, fontWeight: '900' },
  statLbl: { fontSize: 10.5, fontWeight: '700', marginTop: 1 },
  btnGrid: { flexDirection: 'row', gap: 8 },
  primaryActionBtn: {
    flex: 1,
    height: 38,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  primaryActionText: { color: '#FFF', fontSize: 12.5, fontWeight: '700' },
  outlineActionBtn: {
    flex: 1,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  outlineActionText: { fontSize: 12.5, fontWeight: '700' },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  miniPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  emptyBox: { alignItems: 'center', paddingVertical: 20, gap: 8 },
  mediaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gridTile: {
    width: '31.5%',
    height: 110,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    justifyContent: 'center',
    padding: 4,
    position: 'relative',
  },
  reelTile: {
    width: '31.5%',
    height: 155,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
  },
  gridImg: { width: '100%', height: '100%', borderRadius: 10 },
  gridCaption: { fontSize: 11, fontWeight: '600', padding: 4 },
  reelBadge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  unsaveBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  draftCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  draftAction: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: { height: 7, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  bentoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  miniBox: {
    width: '48.2%',
    flexGrow: 1,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  miniVal: { fontSize: 18, fontWeight: '800', marginTop: 3 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    borderRadius: 22,
    padding: 18,
    gap: 14,
    borderWidth: 1,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', textAlign: 'center' },
});
