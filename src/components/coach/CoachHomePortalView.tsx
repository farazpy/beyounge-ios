import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { Palette } from '../../theme/colors';
import { LiveApi } from '../../services/apiClient';
import { useToast } from '../../state/ToastContext';
import { CoachPortalOverview, DEFAULT_MALE_AVATAR } from '../../types/models';
import { GlassCard } from '../GlassCard';
import { PrimaryButton } from '../PrimaryButton';
import { DumbbellLoadingIndicator } from '../DumbbellLoadingIndicator';
import { withReadTimeout } from '../../utils/withReadTimeout';

export function CoachHomePortalView({ onSwitchPersonal }: { onSwitchPersonal?: () => void }) {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const router = useRouter();
  const [data, setData] = useState<CoachPortalOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const pendingRequests = useRef(new Set<string>());
  const requestId = useRef(0);
  const savePending = useRef(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [feeModalOpen, setFeeModalOpen] = useState(false);
  const [spec, setSpec] = useState('Hypertrophy & Conditioning');
  const [city, setCity] = useState('');
  const [fee, setFee] = useState('1499');
  const [exp, setExp] = useState('4');

  const load = useCallback(() => {
    const current = ++requestId.current;
    return withReadTimeout(LiveApi.getCoachPortalOverview())
      .then((res) => { if (current === requestId.current) { setData(res); setLoadError(false); } })
      .catch(() => { if (current === requestId.current) setLoadError(true); })
      .finally(() => { if (current === requestId.current) { setLoading(false); setRefreshing(false); } });
  }, []);

  const refresh = () => { setRefreshing(true); void load(); };

  useEffect(() => {
    void load();
    return () => { requestId.current += 1; };
  }, [load]);

  const respond = async (reqId: string, accept: boolean) => {
    if (pendingRequests.current.has(reqId)) return;
    pendingRequests.current.add(reqId);
    setPendingIds(new Set(pendingRequests.current));
    try {
      await LiveApi.respondCoachRequest(reqId, accept);
      showToast(accept ? 'Athlete added to roster!' : 'Request declined.', 'success');
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Action failed', 'error');
    } finally {
      pendingRequests.current.delete(reqId);
      setPendingIds(new Set(pendingRequests.current));
    }
  };

  if (loading && !data) {
    return (
      <View style={styles.center}>
        <DumbbellLoadingIndicator label="Loading Coach Control Center..." />
      </View>
    );
  }

  if (!data) {
    return <View style={[styles.center, { padding: 24, gap: 16 }]}>
      <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Could not load the coach dashboard.</Text>
      <PrimaryButton title="Try again" onPress={refresh} loading={refreshing} />
    </View>;
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={Palette.purple}
        />
      }
    >
      {loadError && <GlassCard>
        <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Could not refresh the dashboard. Showing previous information.</Text>
        <Pressable accessibilityRole="button" onPress={refresh} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: Palette.purple }}>Try again</Text></Pressable>
      </GlassCard>}
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.kicker, { color: Palette.purple }]}>COACH FITME PORTAL</Text>
          <Text style={[styles.title, { color: colors.text }]}>Control Center</Text>
        </View>
        {onSwitchPersonal && (
          <Pressable
            onPress={onSwitchPersonal}
            style={[styles.switchPill, { borderColor: colors.border, backgroundColor: colors.surface }]}
          >
            <Text style={{ color: colors.text, fontSize: 12, fontWeight: '700' }}>
              My Logs
            </Text>
          </Pressable>
        )}
      </View>

      <View style={styles.kpiRow}>
        <GlassCard style={styles.kpiCard}>
          <Text style={[styles.kpiVal, { color: Palette.purple }]}>
            {data?.clients.length ?? 0}
          </Text>
          <Text style={[styles.kpiLbl, { color: colors.textSecondary }]}>Active Athletes</Text>
        </GlassCard>
        <GlassCard style={styles.kpiCard}>
          <Text style={[styles.kpiVal, { color: Palette.orange }]}>
            {data?.requests.length ?? 0}
          </Text>
          <Text style={[styles.kpiLbl, { color: colors.textSecondary }]}>Pending Requests</Text>
        </GlassCard>
        <GlassCard style={styles.kpiCard}>
          <Text style={[styles.kpiVal, { color: Palette.emerald }]}>
            ₹{Math.round((data?.walletAvailablePaise ?? 0) / 100)}
          </Text>
          <Text style={[styles.kpiLbl, { color: colors.textSecondary }]}>Wallet</Text>
        </GlassCard>
      </View>

      <GlassCard>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Incoming Coaching Requests
        </Text>
        {(data?.requests.length ?? 0) === 0 ? (
          <Text style={[styles.empty, { color: colors.textSecondary }]}>
            No pending client inquiries right now.
          </Text>
        ) : (
          data?.requests.map((r) => (
            <View key={r.id} style={[styles.reqRow, { borderColor: colors.border }]}>
              <Image
                source={{ uri: r.memberPhoto || DEFAULT_MALE_AVATAR }}
                style={styles.avatar}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.name, { color: colors.text }]}>
                  {r.displayName || r.username || 'Athlete'}
                </Text>
                <Text numberOfLines={2} style={[styles.details, { color: colors.textSecondary }]}>
                  {r.details}
                </Text>
              </View>
              <View style={styles.btnCol}>
                <Pressable
                  onPress={() => respond(r.id, true)}
                  disabled={pendingIds.has(r.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Accept coaching request from ${r.displayName || r.username || 'athlete'}`}
                  accessibilityState={{ disabled: pendingIds.has(r.id) }}
                  style={[styles.smBtn, { backgroundColor: Palette.emerald }]}
                >
                  <Ionicons name="checkmark" size={16} color="#FFF" />
                </Pressable>
                <Pressable
                  onPress={() => respond(r.id, false)}
                  disabled={pendingIds.has(r.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Decline coaching request from ${r.displayName || r.username || 'athlete'}`}
                  accessibilityState={{ disabled: pendingIds.has(r.id) }}
                  style={[styles.smBtn, { backgroundColor: Palette.red }]}
                >
                  <Ionicons name="close" size={16} color="#FFF" />
                </Pressable>
              </View>
            </View>
          ))
        )}
      </GlassCard>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Pressable
          onPress={() => router.push('/live-setup')}
          style={[styles.liveBanner, { backgroundColor: Palette.purple, flex: 1 }]}
        >
          <Ionicons name="radio" size={20} color="#FFF" />
          <Text style={styles.liveBannerText}>Go Live</Text>
        </Pressable>
        <Pressable
          onPress={() => setFeeModalOpen(true)}
          style={[styles.liveBanner, { backgroundColor: '#1E1B4B', flex: 1 }]}
        >
          <Ionicons name="pricetag-outline" size={20} color="#FFF" />
          <Text style={styles.liveBannerText}>Edit Fee & Bio</Text>
        </Pressable>
      </View>

      <Modal visible={feeModalOpen} transparent animationType="slide" onRequestClose={() => setFeeModalOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: 20 }}>
          <View style={{ backgroundColor: colors.surface, borderRadius: 20, padding: 16, gap: 10, borderWidth: 1, borderColor: colors.border }}>
            <Text style={{ color: colors.text, fontSize: 17, fontWeight: '800' }}>Coach Portfolio & Pricing</Text>
            <TextInput value={spec} onChangeText={setSpec} placeholder="Specialization" placeholderTextColor={colors.textTertiary} style={{ height: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, color: colors.text }} />
            <TextInput value={city} onChangeText={setCity} placeholder="City, Country" placeholderTextColor={colors.textTertiary} style={{ height: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, color: colors.text }} />
            <TextInput value={fee} onChangeText={setFee} keyboardType="number-pad" placeholder="Monthly Fee (INR)" placeholderTextColor={colors.textTertiary} style={{ height: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, color: colors.text }} />
            <TextInput value={exp} onChangeText={setExp} keyboardType="number-pad" placeholder="Experience (Years)" placeholderTextColor={colors.textTertiary} style={{ height: 44, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, color: colors.text }} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <PrimaryButton title="Cancel" onPress={() => setFeeModalOpen(false)} style={{ flex: 1 }} />
              <PrimaryButton
                title="Save"
                style={{ flex: 1 }}
                loading={savingProfile}
                onPress={async () => {
                  if (savePending.current) return;
                  if (!spec.trim() || !Number.isFinite(Number(fee)) || !fee.trim() || Number(fee) < 0 || !Number.isFinite(Number(exp)) || !exp.trim() || Number(exp) < 0) {
                    showToast('Enter a specialization and valid non-negative fee and experience.', 'error');
                    return;
                  }
                  savePending.current = true;
                  setSavingProfile(true);
                  try {
                  await LiveApi.updateCoachProfile({
                    specialization: spec.trim(),
                    cityLocation: city.trim(),
                    monthlyFee: fee.trim(),
                    experienceYears: exp.trim(),
                  });
                  setFeeModalOpen(false);
                  showToast('Coach pricing & portfolio saved!', 'success');
                  } catch {
                    showToast('Could not save coach details. Please try again.', 'error');
                  } finally {
                    savePending.current = false;
                    setSavingProfile(false);
                  }
                }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  content: { padding: 16, paddingBottom: 112, gap: 14 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kicker: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  title: { fontSize: 24, fontWeight: '800' },
  switchPill: { borderWidth: 1, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: { flex: 1, alignItems: 'center', paddingVertical: 14 },
  kpiVal: { fontSize: 20, fontWeight: '800' },
  kpiLbl: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 8 },
  empty: { fontSize: 13 },
  reqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: { width: 42, height: 42, borderRadius: 21 },
  name: { fontSize: 14, fontWeight: '700' },
  details: { fontSize: 12, marginTop: 2 },
  btnCol: { flexDirection: 'row', gap: 6 },
  smBtn: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  liveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 16,
  },
  liveBannerText: { color: '#FFF', fontSize: 15, fontWeight: '800' },
});
