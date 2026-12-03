import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { ThemePreference, useTheme } from '../src/theme/ThemeContext';
import { useAuth } from '../src/state/AuthContext';
import { useAppMode } from '../src/state/ModeContext';
import { useToast } from '../src/state/ToastContext';
import { LiveApi } from '../src/services/apiClient';
import { DietPrefsStorage, DEFAULT_DIET_PREFS, ExtendedDietPrefs } from '../src/services/dietPrefsStorage';
import { UserIntegration, UserProfile } from '../src/types/models';
import { Palette } from '../src/theme/colors';
import { GlassCard } from '../src/components/GlassCard';
import { PrimaryButton } from '../src/components/PrimaryButton';
import { DietCustomizerSheet } from '../src/components/DietCustomizerSheet';
import { withReadTimeout } from '../src/utils/withReadTimeout';

const THEME_OPTIONS: ThemePreference[] = ['SYSTEM', 'DARK', 'LIGHT'];
const PROVIDERS = ['Apple Health', 'Strava', 'Garmin', 'MyFitnessPal'];
const UNITS_KEY = 'beyounge_measurement_units';
const DELETE_REASONS = [
  'I achieved my fitness goals',
  'The app is difficult to use',
  'Found a better alternative',
  'Privacy concerns',
  'Other / Prefer not to say',
];

const SCREEN_TITLES: Record<string, string> = {
  SETTINGS: 'Settings',
  EDIT: 'Edit Profile',
  FOLLOWS: 'Connections',
  PRIVACY: 'Privacy & Safety',
  NOTIFICATIONS: 'Notifications',
  THEME: 'Theme & Appearance',
  INTEGRATIONS: 'Connected Accounts',
};

export default function ProfileSubScreen() {
  const { screen = 'SETTINGS', initialTab = 'followers' } = useLocalSearchParams<{
    screen?: string;
    initialTab?: 'followers' | 'following';
  }>();
  const { profile } = useAuth();
  return <ProfileSubContent key={`${profile?.uid || 'signed-out'}:${screen}`} screen={screen} initialTab={initialTab} />;
}

function ProfileSubContent({ screen, initialTab }: { screen: string; initialTab: 'followers' | 'following' }) {
  const { colors, preference, setPreference, storageError: themeStorageError } = useTheme();
  const { profile, appLockEnabled, toggleAppLock, updateUserProfile, signOut } = useAuth();
  const { reopenAppTour } = useAppMode();
  const { showToast } = useToast();
  const router = useRouter();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [bioLink, setBioLink] = useState(profile?.bioLink || '');
  const [height, setHeight] = useState(String(profile?.height || ''));
  const [weight, setWeight] = useState(String(profile?.weight || ''));
  const [fitnessGoal, setFitnessGoal] = useState(profile?.fitnessGoal || '');
  const [saving, setSaving] = useState(false);
  const saveProfilePending = useRef(false);

  const [followsTab, setFollowsTab] = useState<'followers' | 'following'>(
    initialTab === 'following' ? 'following' : 'followers'
  );
  const [followers, setFollowers] = useState<UserProfile[]>([]);
  const [following, setFollowing] = useState<UserProfile[]>([]);
  const [requests, setRequests] = useState<UserProfile[]>([]);
  const [blocked, setBlocked] = useState<UserProfile[]>([]);
  const [integrations, setIntegrations] = useState<UserIntegration[]>([]);
  const [listErrors, setListErrors] = useState<string[]>([]);
  const [listAttempt, setListAttempt] = useState(0);
  const [listLoading, setListLoading] = useState(false);
  const [pendingUsers, setPendingUsers] = useState<Set<string>>(new Set());
  const pendingActions = useRef(new Set<string>());

  // Preferences & Modals inside Settings
  const [unitSystem, setUnitSystem] = useState<'Metric' | 'Imperial'>('Metric');
  const unitSavePending = useRef(false);
  const unitChanged = useRef(false);
  const [dietPrefs, setDietPrefs] = useState<ExtendedDietPrefs>(DEFAULT_DIET_PREFS);
  const [showDietCustomizer, setShowDietCustomizer] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteReason, setDeleteReason] = useState(DELETE_REASONS[0]);

  useEffect(() => {
    // The selected connections tab follows the deep-link parameter.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFollowsTab(initialTab === 'following' ? 'following' : 'followers');
  }, [initialTab]);

  useEffect(() => {
    AsyncStorage.getItem(UNITS_KEY)
      .then((val) => {
        if (!unitChanged.current && (val === 'Imperial' || val === 'Metric')) setUnitSystem(val);
      })
      .catch(() => {});
    DietPrefsStorage.load().then(setDietPrefs).catch(() => {});
  }, []);

  useEffect(() => {
    if (!profile?.uid) return;
    let active = true;
    // This effect starts the selected private list read and owns its loading state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setListLoading(true);
    setListErrors([]);
    if (screen === 'FOLLOWS') {
      Promise.allSettled([
        withReadTimeout(LiveApi.getFollowers(profile.uid)),
        withReadTimeout(LiveApi.getFollowing(profile.uid)),
        withReadTimeout(LiveApi.getFollowRequests()),
      ])
        .then(([fl, fg, rq]) => {
          if (!active) return;
          const errors: string[] = [];
          if (fl.status === 'fulfilled') setFollowers(fl.value); else errors.push('followers');
          if (fg.status === 'fulfilled') setFollowing(fg.value); else errors.push('following');
          if (rq.status === 'fulfilled') setRequests(rq.value); else errors.push('follow requests');
          setListErrors(errors);
        })
        .finally(() => { if (active) setListLoading(false); });
    } else if (screen === 'PRIVACY') {
      withReadTimeout(LiveApi.getBlockedUsers()).then((value) => { if (active) setBlocked(value); })
        .catch(() => { if (active) setListErrors(['blocked users']); })
        .finally(() => { if (active) setListLoading(false); });
    } else if (screen === 'INTEGRATIONS') {
      withReadTimeout(LiveApi.getIntegrations()).then((value) => { if (active) setIntegrations(value); })
        .catch(() => { if (active) setListErrors(['integrations']); })
        .finally(() => { if (active) setListLoading(false); });
    } else {
      setListLoading(false);
    }
    return () => { active = false; };
  }, [screen, profile?.uid, listAttempt]);

  const respondToFollow = async (person: UserProfile, accept: boolean) => {
    if (pendingActions.current.has(person.uid)) return;
    pendingActions.current.add(person.uid);
    setPendingUsers(new Set(pendingActions.current));
    try {
      await LiveApi.respondFollowRequest(person.uid, accept);
      setRequests((previous) => previous.filter((item) => item.uid !== person.uid));
      if (accept) setFollowers((previous) => previous.some((item) => item.uid === person.uid) ? previous : [person, ...previous]);
    } catch {
      showToast('Could not update follow request. Please try again.', 'error');
    } finally {
      pendingActions.current.delete(person.uid);
      setPendingUsers(new Set(pendingActions.current));
    }
  };

  const unblockUser = async (uid: string) => {
    if (pendingActions.current.has(uid)) return;
    pendingActions.current.add(uid);
    setPendingUsers(new Set(pendingActions.current));
    try {
      await LiveApi.unblockUser(uid);
      setBlocked((previous) => previous.filter((person) => person.uid !== uid));
    } catch {
      showToast('Could not unblock this user.', 'error');
    } finally {
      pendingActions.current.delete(uid);
      setPendingUsers(new Set(pendingActions.current));
    }
  };

  const handleSaveEdit = async () => {
    if (saveProfilePending.current) return;
    if (!displayName.trim()) { showToast('Enter your name.', 'error'); return; }
    const parsedHeight = Number(height);
    const parsedWeight = Number(weight);
    if (height.trim() && (!Number.isFinite(parsedHeight) || parsedHeight < 50 || parsedHeight > 250)) {
      showToast('Enter a valid height (50–250 cm).', 'error'); return;
    }
    if (weight.trim() && (!Number.isFinite(parsedWeight) || parsedWeight < 20 || parsedWeight > 300)) {
      showToast('Enter a valid weight (20–300 kg).', 'error'); return;
    }
    saveProfilePending.current = true;
    setSaving(true);
    try {
      await updateUserProfile({
        displayName: displayName.trim(),
        bio: bio.trim(),
        bioLink: bioLink.trim(),
        height: height.trim() ? parsedHeight : profile?.height,
        weight: weight.trim() ? parsedWeight : profile?.weight,
        fitnessGoal: fitnessGoal.trim(),
      });
      showToast('Profile saved.', 'success');
      router.back();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save', 'error');
    } finally {
      saveProfilePending.current = false;
      setSaving(false);
    }
  };

  const handleToggleLock = async (next: boolean) => {
    const ok = await toggleAppLock(next);
    if (!ok && next) {
      Alert.alert(
        'Biometrics unavailable',
        'Enable Face ID or Touch ID on your device to use App Lock.'
      );
    } else {
      showToast(next ? 'App Lock Enabled' : 'App Lock Disabled', 'info');
    }
  };

  const handleClearCache = async () => {
    try {
      const keys = await AsyncStorage.getAllKeys();
      const cacheKeys = keys.filter((k) => k.startsWith('beyounge_cache_') || k.startsWith('beyounge_search_'));
      if (cacheKeys.length > 0) {
        await AsyncStorage.multiRemove(cacheKeys);
      }
      showToast(`Cleared ${cacheKeys.length} cached entries.`, 'success');
    } catch {
      showToast('Cache already clean.', 'info');
    }
  };

  const handleConfirmLogout = () => {
    Alert.alert('Log Out of Beyounge', 'Are you sure you want to log out of this device?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: () => {
          signOut().catch(() => {});
        },
      },
    ]);
  };

  const handleDeleteAccount = async () => {
    const expected = (profile?.username || '').trim().toLowerCase();
    if (expected && deleteConfirmText.trim().toLowerCase() !== expected) {
      showToast(`Type "${profile?.username}" to confirm.`, 'error');
      return;
    }
    try {
      await updateUserProfile({
        isDiscoverable: false,
        isPrivateAccount: true,
        bio: `[Account deactivation requested: ${deleteReason}]`,
      });
      setDeleteOpen(false);
      showToast('Account deletion request recorded.', 'info');
      await signOut();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to process request', 'error');
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={10}>
          <Ionicons name="chevron-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={[styles.title, { color: colors.text }]}>
          {SCREEN_TITLES[screen] || screen}
        </Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {listErrors.length > 0 && <Pressable accessibilityRole="button" onPress={() => setListAttempt((value) => value + 1)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 }}>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Could not load {listErrors.join(', ')}. Tap to retry.</Text>
        </Pressable>}
        {/* ==================== COMPREHENSIVE SETTINGS (Android ProfileSettingsView) ==================== */}
        {screen === 'SETTINGS' && (
          <>
            <SectionGroupLabel label="ACCOUNT" dotColor="#3B82F6" />
            <GlassCard style={{ paddingVertical: 4, gap: 0 }}>
              <SettingsRow
                icon="create-outline"
                title="Edit Profile"
                subtitle="Name, bio, link & body metrics"
                tint="#3B82F6"
                onPress={() => router.push('/profile-sub?screen=EDIT')}
              />
              <SettingsRow
                icon="lock-closed-outline"
                title="Privacy & Blocked Users"
                subtitle="Control who sees your posts & DMs"
                tint="#8B5CF6"
                onPress={() => router.push('/profile-sub?screen=PRIVACY')}
              />
              <View style={[styles.settingsSwitchRow, { borderTopColor: colors.border }]}>
                <View style={[styles.rowIconWrap, { backgroundColor: '#8B5CF620' }]}>
                  <Ionicons name="finger-print" size={18} color="#8B5CF6" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>App Lock</Text>
                  <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                    Face ID / Touch ID unlock
                  </Text>
                </View>
                <Switch
                  value={appLockEnabled}
                  onValueChange={handleToggleLock}
                  trackColor={{ false: colors.fill, true: Palette.secondary }}
                />
              </View>
              <SettingsRow
                icon="key-outline"
                title="Connected Accounts"
                subtitle="Apple Health, Strava & Garmin sync"
                tint="#6366F1"
                onPress={() => router.push('/profile-sub?screen=INTEGRATIONS')}
              />
              <SettingsRow
                icon="ribbon-outline"
                title={profile?.role === 'coach' ? 'Coach Application & Status' : 'Register as Coach'}
                subtitle="Certified trainer status & monetization"
                tint="#EF4444"
                onPress={() => router.push('/coach-register')}
              />
              <SettingsRow
                icon="trophy-outline"
                title="Achievements & Badges"
                subtitle="Milestones, streaks & trophies"
                tint="#F59E0B"
                onPress={() => router.push('/achievements')}
                isLast
              />
            </GlassCard>

            <SectionGroupLabel label="PREFERENCES" dotColor="#EC4899" />
            <GlassCard style={{ paddingVertical: 4, gap: 0 }}>
              <SettingsRow
                icon="notifications-outline"
                title="Notifications"
                subtitle="Sleep quiet hours & voice coaching cues"
                tint="#F59E0B"
                onPress={() => router.push('/profile-sub?screen=NOTIFICATIONS')}
              />
              <SettingsRow
                icon="color-palette-outline"
                title="Theme & Appearance"
                subtitle="AMOLED dark, crisp light, or system"
                tint="#EC4899"
                onPress={() => router.push('/profile-sub?screen=THEME')}
              />
              <SettingsRow
                icon="options-outline"
                title="Diet Screen Layout"
                subtitle="Prioritize hydration, macros & supplements"
                tint="#0EA5E9"
                onPress={() => setShowDietCustomizer(true)}
              />
              <SettingsRow
                icon="globe-outline"
                title="Language & Units"
                subtitle={`English (US) • ${unitSystem} preference; app values currently use metric`}
                tint="#06B6D4"
                onPress={async () => {
                  if (unitSavePending.current) return;
                  unitSavePending.current = true;
                  unitChanged.current = true;
                  const next = unitSystem === 'Metric' ? 'Imperial' : 'Metric';
                  try {
                    await AsyncStorage.setItem(UNITS_KEY, next);
                    setUnitSystem(next);
                    showToast(`${next} preference saved. App values currently use metric.`, 'info');
                  } catch {
                    showToast('Could not save unit preference.', 'error');
                  } finally {
                    unitSavePending.current = false;
                  }
                }}
              />
              <SettingsRow
                icon="barbell-outline"
                title="Workout History & Audit"
                subtitle="Completed training sessions & scores"
                tint="#EF4444"
                onPress={() => router.push('/workout-history')}
              />
              <SettingsRow
                icon="compass-outline"
                title="Replay Interactive App Tour"
                subtitle="Walk through Discover & FitMe essentials"
                tint={Palette.emerald}
                onPress={() => {
                  reopenAppTour();
                  router.back();
                }}
                isLast
              />
            </GlassCard>

            <SectionGroupLabel label="DATA & SUPPORT" dotColor={Palette.emerald} />
            <GlassCard style={{ paddingVertical: 4, gap: 0 }}>
              <SettingsRow
                icon="server-outline"
                title="Storage & Cache"
                subtitle="Clear local search & feed cache"
                tint={Palette.emerald}
                onPress={handleClearCache}
              />
              <SettingsRow
                icon="help-circle-outline"
                title="Help & Support"
                subtitle="Guides, community guidelines & FAQs"
                tint="#7C3AED"
                onPress={() =>
                  Alert.alert('Beyounge Support', 'Need help? Reach us anytime via Community or Coaches Hub.')
                }
              />
              <SettingsRow
                icon="information-circle-outline"
                title="About Beyounge"
                subtitle="Version 20.0 • Powered by FitMe Engine"
                tint="#6366F1"
                onPress={() =>
                  showToast('Beyounge v20.0 • Powered by FitMe Engine', 'info')
                }
                isLast
              />
            </GlassCard>

            {profile?.isAdmin && (
              <>
                <SectionGroupLabel label="ADMIN" dotColor={Palette.emerald} />
                <GlassCard style={{ paddingVertical: 4, gap: 0 }}>
                  <SettingsRow
                    icon="list-outline"
                    title="System Activity & Audit Logs"
                    subtitle="Inspect telemetry & activity events"
                    tint={Palette.emerald}
                    onPress={() => router.push('/notifications')}
                    isLast
                  />
                </GlassCard>
              </>
            )}

            <Pressable
              onPress={handleConfirmLogout}
              style={[styles.logoutBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Text style={{ color: Palette.emerald, fontWeight: '800', fontSize: 15 }}>Log Out</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                setDeleteConfirmText('');
                setDeleteOpen(true);
              }}
              style={[styles.deleteBtn, { backgroundColor: Palette.red }]}
            >
              <Text style={{ color: '#FFF', fontWeight: '800', fontSize: 15 }}>
                Delete My Account
              </Text>
            </Pressable>
          </>
        )}

        {/* ==================== EDIT PROFILE ==================== */}
        {screen === 'EDIT' && (
          <GlassCard>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Display Name</Text>
            <TextInput
              value={displayName}
              onChangeText={setDisplayName}
              style={[
                styles.input,
                { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
              ]}
            />
            <Text style={[styles.label, { color: colors.textSecondary }]}>Bio</Text>
            <TextInput
              value={bio}
              onChangeText={setBio}
              multiline
              style={[
                styles.input,
                { height: 76, color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
              ]}
            />
            <Text style={[styles.label, { color: colors.textSecondary }]}>Website / Bio Link</Text>
            <TextInput
              value={bioLink}
              onChangeText={setBioLink}
              autoCapitalize="none"
              style={[
                styles.input,
                { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
              ]}
            />
            <Text style={[styles.label, { color: colors.textSecondary }]}>Fitness Goal</Text>
            <TextInput
              value={fitnessGoal}
              onChangeText={setFitnessGoal}
              style={[
                styles.input,
                { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
              ]}
            />
            <View style={styles.twoCol}>
              <View style={styles.flex}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Height (cm)</Text>
                <TextInput
                  value={height}
                  onChangeText={setHeight}
                  keyboardType="numeric"
                  style={[
                    styles.input,
                    { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                  ]}
                />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Weight (kg)</Text>
                <TextInput
                  value={weight}
                  onChangeText={setWeight}
                  keyboardType="numeric"
                  style={[
                    styles.input,
                    { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border },
                  ]}
                />
              </View>
            </View>
            <PrimaryButton
              title="Save Changes"
              onPress={() => {
                handleSaveEdit().catch(() => {});
              }}
              loading={saving}
              style={{ marginTop: 18 }}
            />
          </GlassCard>
        )}

        {/* ==================== THEME ==================== */}
        {screen === 'THEME' && (
          <>
            <GlassCard>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Appearance</Text>
              {themeStorageError ? <Text accessibilityLiveRegion="polite" style={{ color: colors.textSecondary }}>The saved theme could not be accessed. Choose a theme to try saving it again.</Text> : null}
              <View style={styles.segmentRow}>
                {THEME_OPTIONS.map((opt) => {
                  const active = preference === opt;
                  return (
                    <Pressable
                      key={opt}
                      onPress={() => { void setPreference(opt).catch(() => showToast('Theme changed for now, but could not be saved.', 'error')); }}
                      style={[
                        styles.segmentBtn,
                        {
                          backgroundColor: active ? Palette.secondary : colors.fill,
                          borderColor: active ? Palette.secondary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? '#FFFFFF' : colors.textSecondary,
                          fontWeight: '700',
                          fontSize: 13,
                        }}
                      >
                        {opt === 'SYSTEM' ? 'System' : opt === 'DARK' ? 'AMOLED' : 'Light'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </GlassCard>

            <GlassCard>
              <ToggleItem
                title="Face ID / Touch ID App Lock"
                subtitle="Require biometrics when opening Beyounge"
                value={appLockEnabled}
                onChange={handleToggleLock}
              />
            </GlassCard>
          </>
        )}

        {/* ==================== PRIVACY ==================== */}
        {screen === 'PRIVACY' && (
          <>
            <GlassCard>
              <ToggleItem
                title="Private Account"
                subtitle="Require approval for new followers"
                value={Boolean(profile?.isPrivateAccount)}
                onChange={(v) => updateUserProfile({ isPrivateAccount: v })}
              />
              <ToggleItem
                title="Discoverable in Explore"
                subtitle="Allow athletes to find you in search"
                value={profile?.isDiscoverable !== false}
                onChange={(v) => updateUserProfile({ isDiscoverable: v })}
              />
              <ToggleItem
                title="Show Activity Status"
                subtitle="Display when you are online or training"
                value={profile?.showActivityStatus !== false}
                onChange={(v) => updateUserProfile({ showActivityStatus: v })}
              />
              <ToggleItem
                title="Auto-Share Workouts"
                subtitle="Share completed workouts with your feed"
                value={profile?.autoShareWorkouts !== false}
                onChange={(v) => updateUserProfile({ autoShareWorkouts: v })}
              />
              <ToggleItem
                title="Contact Discovery"
                subtitle="Allow contacts to find your Beyounge profile"
                value={profile?.allowContactDiscovery !== false}
                onChange={(v) => updateUserProfile({ allowContactDiscovery: v })}
              />
            </GlassCard>

            <GlassCard>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Blocked Users ({blocked.length})
              </Text>
              {blocked.length === 0 ? (
                <Text style={[styles.empty, { color: colors.textSecondary }]}>
                  {listLoading ? 'Loading blocked users…' : listErrors.includes('blocked users') ? 'Blocked users unavailable.' : 'No blocked users.'}
                </Text>
              ) : (
                blocked.map((u) => (
                  <View key={u.uid} style={[styles.listRow, { borderTopColor: colors.border }]}>
                    <Text style={{ color: colors.text, fontWeight: '700' }}>@{u.username}</Text>
                    <Pressable
                      onPress={() => { void unblockUser(u.uid); }}
                      disabled={pendingUsers.has(u.uid)}
                      accessibilityRole="button"
                      accessibilityLabel={`Unblock ${u.username}`}
                      accessibilityState={{ disabled: pendingUsers.has(u.uid) }}
                    >
                      <Text style={{ color: Palette.secondary, fontWeight: '700' }}>Unblock</Text>
                    </Pressable>
                  </View>
                ))
              )}
            </GlassCard>
          </>
        )}

        {/* ==================== NOTIFICATIONS ==================== */}
        {screen === 'NOTIFICATIONS' && (
          <GlassCard>
            <ToggleItem
              title="Do Not Disturb (Sleep)"
              subtitle="Silence goal reminders overnight"
              value={profile?.doNotDisturbSleep !== false}
              onChange={(v) => updateUserProfile({ doNotDisturbSleep: v })}
            />
            <ToggleItem
              title="Voice Coaching Cues"
              subtitle="Speak exercise cues during guided sessions"
              value={profile?.voiceRemindersEnabled !== false}
              onChange={(v) => updateUserProfile({ voiceRemindersEnabled: v })}
            />
          </GlassCard>
        )}

        {/* ==================== FOLLOWS (Split Followers | Following Tabs matching Android) ==================== */}
        {screen === 'FOLLOWS' && (
          <>
            {requests.length > 0 && (
              <GlassCard>
                <Text style={[styles.sectionTitle, { color: Palette.emerald }]}>
                  Follow Requests ({requests.length})
                </Text>
                {requests.map((u) => (
                  <View key={u.uid} style={[styles.listRow, { borderTopColor: colors.border }]}>
                    <Text style={{ color: colors.text, fontWeight: '700' }}>
                      {u.displayName || u.username}
                    </Text>
                    <View style={styles.reqBtns}>
                      <Pressable
                        onPress={() => { void respondToFollow(u, true); }}
                        disabled={pendingUsers.has(u.uid)}
                        accessibilityRole="button"
                        accessibilityLabel={`Accept follow request from ${u.username}`}
                        accessibilityState={{ disabled: pendingUsers.has(u.uid) }}
                      >
                        <Text style={{ color: Palette.emerald, fontWeight: '700' }}>Accept</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => { void respondToFollow(u, false); }}
                        disabled={pendingUsers.has(u.uid)}
                        accessibilityRole="button"
                        accessibilityLabel={`Decline follow request from ${u.username}`}
                        accessibilityState={{ disabled: pendingUsers.has(u.uid) }}
                      >
                        <Text style={{ color: colors.textSecondary }}>Decline</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </GlassCard>
            )}

            <View style={[styles.followsTabs, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {(['followers', 'following'] as const).map((tabKey) => {
                const active = followsTab === tabKey;
                const count = tabKey === 'followers' ? followers.length : following.length;
                return (
                  <Pressable
                    key={tabKey}
                    onPress={() => setFollowsTab(tabKey)}
                    style={[
                      styles.followsTabBtn,
                      active && { backgroundColor: `${Palette.emerald}22` },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? Palette.emerald : colors.textSecondary,
                        fontWeight: active ? '800' : '600',
                        fontSize: 13.5,
                      }}
                    >
                      {tabKey === 'followers' ? `Followers (${count})` : `Following (${count})`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <GlassCard>
              {(followsTab === 'followers' ? followers : following).length === 0 ? (
                <Text style={[styles.empty, { color: colors.textSecondary }]}>
                  {listLoading ? 'Loading connections…' : listErrors.includes(followsTab) ? 'Connections unavailable.' : followsTab === 'followers' ? 'No followers yet.' : 'Not following anyone yet.'}
                </Text>
              ) : (
                (followsTab === 'followers' ? followers : following).map((u, idx) => (
                  <Pressable
                    key={u.uid}
                    onPress={() => router.push(`/user/${u.uid}`)}
                    style={[
                      styles.listRow,
                      idx === 0 && { borderTopWidth: 0 },
                      { borderTopColor: colors.border },
                    ]}
                  >
                    <View>
                      <Text style={{ color: colors.text, fontWeight: '700' }}>
                        {u.displayName || u.username}
                      </Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>@{u.username}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.textTertiary} />
                  </Pressable>
                ))
              )}
            </GlassCard>
          </>
        )}

        {/* ==================== INTEGRATIONS ==================== */}
        {screen === 'INTEGRATIONS' && (
          <GlassCard>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Connected Health & Fitness Apps
            </Text>
            <Text style={{ color: colors.textSecondary, marginBottom: 8 }}>These saved profile flags do not connect or sync services on iPhone. Provider authorization is not set up yet.</Text>
            {PROVIDERS.map((prov) => {
              const found = integrations.find((i) => i.provider === prov);
              const connected = Boolean(found?.connected);
              return (
                <ToggleItem
                  key={prov}
                  title={prov}
                  subtitle={listLoading ? 'Loading…' : listErrors.includes('integrations') ? 'Status unavailable' : connected ? 'Marked connected; iPhone connection unverified' : 'iPhone connection unavailable'}
                  value={connected}
                  disabled={listLoading || listErrors.includes('integrations')}
                  onChange={async (next) => {
                    if (next) {
                      showToast(`${prov} authorization is not available on iPhone yet.`, 'info');
                      return;
                    }
                    await LiveApi.updateIntegration(prov, next, profile?.username || '');
                    try {
                      setIntegrations(await withReadTimeout(LiveApi.getIntegrations()));
                    } catch {
                      setListErrors(['integrations']);
                      showToast('Integration updated, but its status could not be refreshed.', 'info');
                    }
                  }}
                />
              );
            })}
          </GlassCard>
        )}
      </ScrollView>

      <DietCustomizerSheet
        visible={showDietCustomizer}
        prefs={dietPrefs}
        onChange={(next) => {
          const merged = { ...dietPrefs, ...next };
          setDietPrefs(merged);
          void DietPrefsStorage.save(merged).catch(() => showToast('Could not save diet layout preferences.', 'error'));
        }}
        onClose={() => setShowDietCustomizer(false)}
      />

      {/* Delete My Account Bottom Sheet */}
      <Modal
        visible={deleteOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setDeleteOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.deleteSheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="warning" size={32} color={Palette.red} style={{ alignSelf: 'center' }} />
            <Text style={[styles.deleteTitle, { color: colors.text }]}>Delete Account</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 13, textAlign: 'center' }}>
              Select a reason and confirm @{profile?.username || 'your username'} to deactivate your account.
            </Text>

            <View style={{ gap: 6 }}>
              {DELETE_REASONS.map((r) => {
                const picked = deleteReason === r;
                return (
                  <Pressable
                    key={r}
                    onPress={() => setDeleteReason(r)}
                    style={[
                      styles.reasonPill,
                      {
                        backgroundColor: picked ? `${Palette.red}18` : colors.fill,
                        borderColor: picked ? Palette.red : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: picked ? Palette.red : colors.text, fontSize: 12.5, fontWeight: '600' }}>
                      {r}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              value={deleteConfirmText}
              onChangeText={setDeleteConfirmText}
              placeholder={`Type ${profile?.username || 'username'} to confirm`}
              placeholderTextColor={colors.textTertiary}
              autoCapitalize="none"
              style={[styles.input, { color: colors.text, backgroundColor: colors.fill, borderColor: colors.border }]}
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
              <Pressable
                onPress={() => setDeleteOpen(false)}
                style={[styles.modalBtn, { backgroundColor: colors.fill }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  handleDeleteAccount().catch(() => {});
                }}
                style={[styles.modalBtn, { backgroundColor: Palette.red }]}
              >
                <Text style={{ color: '#FFF', fontWeight: '700' }}>Confirm Delete</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function SectionGroupLabel({ label, dotColor }: { label: string; dotColor: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.groupRow}>
      <View style={[styles.groupDot, { backgroundColor: dotColor }]} />
      <Text style={[styles.groupText, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

function SettingsRow({
  icon,
  title,
  subtitle,
  tint,
  onPress,
  isLast = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  tint: string;
  onPress: () => void;
  isLast?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.settingsRow,
        !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
      ]}
    >
      <View style={[styles.rowIconWrap, { backgroundColor: `${tint}20` }]}>
        <Ionicons name={icon} size={18} color={tint} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
        <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 12, marginTop: 1 }}>
          {subtitle}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={17} color={colors.textTertiary} />
    </Pressable>
  );
}

function ToggleItem({
  title,
  subtitle,
  value,
  onChange,
  disabled = false,
}: {
  title: string;
  subtitle: string;
  value: boolean;
  onChange: (next: boolean) => void | Promise<unknown>;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  return (
    <View style={[styles.toggleRow, { borderTopColor: colors.border }]}>
      <View style={styles.flex}>
        <Text style={[styles.toggleTitle, { color: colors.text }]}>{title}</Text>
        <Text style={[styles.toggleSub, { color: colors.textSecondary }]}>{subtitle}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={(next) => {
          if (pendingRef.current || disabled) return;
          pendingRef.current = true;
          setPending(true);
          Promise.resolve().then(() => onChange(next))
            .catch(() => showToast(`Could not update ${title}. Please try again.`, 'error'))
            .finally(() => { pendingRef.current = false; setPending(false); });
        }}
        disabled={disabled || pending}
        accessibilityLabel={title}
        trackColor={{ false: colors.fill, true: Palette.secondary }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  backBtn: { width: 40, height: 36, alignItems: 'flex-start', justifyContent: 'center' },
  title: { fontSize: 18, fontWeight: '800' },
  content: { padding: 16, gap: 12, paddingBottom: 42 },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 6,
    marginTop: 6,
  },
  groupDot: { width: 7, height: 7, borderRadius: 3.5 },
  groupText: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8 },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  settingsSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 14.5, fontWeight: '700' },
  logoutBtn: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  deleteBtn: {
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 8 },
  label: { fontSize: 12, fontWeight: '600', marginTop: 10, marginBottom: 6 },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  twoCol: { flexDirection: 'row', gap: 10 },
  segmentRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  segmentBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  toggleTitle: { fontSize: 14, fontWeight: '700' },
  toggleSub: { fontSize: 12, marginTop: 2 },
  empty: { fontSize: 13, marginTop: 4 },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  reqBtns: { flexDirection: 'row', gap: 14 },
  followsTabs: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  followsTabBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  deleteSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 20,
    paddingBottom: 34,
    gap: 12,
  },
  deleteTitle: { fontSize: 19, fontWeight: '800', textAlign: 'center' },
  reasonPill: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  modalBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
