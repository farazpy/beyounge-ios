import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTheme } from '../../theme/ThemeContext';
import { Palette } from '../../theme/colors';
import { LiveApi } from '../../services/apiClient';
import { useToast } from '../../state/ToastContext';
import { CoachPortalOverview } from '../../types/models';
import { GlassCard } from '../GlassCard';
import { PrimaryButton } from '../PrimaryButton';
import { withReadTimeout } from '../../utils/withReadTimeout';

export function CoachEarningsPortalView() {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const [data, setData] = useState<CoachPortalOverview | null>(null);
  const [amount, setAmount] = useState('500');
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const pending = useRef(false);
  const requestId = useRef(0);

  const load = () => {
    const id = ++requestId.current;
    return withReadTimeout(LiveApi.getCoachPortalOverview())
      .then((result) => { if (id === requestId.current) { setData(result); setLoadError(false); } })
      .catch(() => { if (id === requestId.current) setLoadError(true); })
      .finally(() => { if (id === requestId.current) setLoading(false); });
  };

  useEffect(() => {
    load();
    return () => { requestId.current += 1; };
  }, []);

  const handleWithdraw = async () => {
    const val = Number(amount);
    if (!/^\d+(?:\.\d{1,2})?$/.test(amount.trim()) || !Number.isSafeInteger(Math.round(val * 100)) || val < 100) {
      showToast('Enter at least ₹100 with no more than two decimal places.', 'error');
      return;
    }
    if (pending.current || !data || loadError || loading) return;
    if (Math.round(val * 100) > data.walletAvailablePaise) {
      showToast('Amount exceeds the available balance.', 'error');
      return;
    }
    pending.current = true;
    setSubmitting(true);
    try {
      await LiveApi.requestCoachWithdrawal(val);
      showToast('Payout request queued!', 'success');
      setLoading(true);
      await load();
    } catch {
      setLoadError(true);
      showToast('Could not confirm the payout request. Refresh and check withdrawal history before retrying.', 'error', true);
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  };

  const balanceInr = ((data?.walletAvailablePaise ?? 0) / 100).toFixed(2);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={[styles.title, { color: colors.text }]}>Earnings & Razorpay Wallet</Text>

      <GlassCard style={styles.balanceCard}>
        <Text style={[styles.lbl, { color: colors.textSecondary }]}>Available for Payout</Text>
        <Text style={[styles.balance, { color: Palette.emerald }]}>{data ? `₹${balanceInr}` : loading ? 'Loading…' : 'Unavailable'}</Text>
      </GlassCard>

      {loadError && (
        <GlassCard>
          <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>Could not refresh payout information.</Text>
          <Pressable accessibilityRole="button" onPress={() => { setLoading(true); void load(); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: Palette.purple }}>Try again</Text></Pressable>
        </GlassCard>
      )}

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Request Payout (INR)</Text>
        <TextInput
          value={amount}
          onChangeText={setAmount}
          keyboardType="numeric"
          placeholder="Amount in INR"
          placeholderTextColor={colors.textTertiary}
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        />
        <PrimaryButton title="Request Payout" onPress={handleWithdraw} loading={submitting} disabled={!data || loadError || loading} />
      </GlassCard>

      <GlassCard style={styles.card}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Withdrawal History</Text>
        {!data ? (
          <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{loading ? 'Loading payouts…' : 'Payout history unavailable.'}</Text>
        ) : data.withdrawals.length === 0 ? (
          <Text style={{ color: colors.textSecondary, fontSize: 13 }}>No payouts yet.</Text>
        ) : (
          data?.withdrawals.map((w) => (
            <View key={w.id} style={[styles.wRow, { borderColor: colors.border }]}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>
                ₹{(w.amount_paise / 100).toFixed(2)}
              </Text>
              <Text style={{ color: Palette.purple, fontWeight: '700', fontSize: 12 }}>
                {w.status}
              </Text>
            </View>
          ))
        )}
      </GlassCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 112, gap: 12 },
  title: { fontSize: 22, fontWeight: '800' },
  balanceCard: { alignItems: 'center', paddingVertical: 20 },
  lbl: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  balance: { fontSize: 34, fontWeight: '800', marginTop: 4 },
  card: { gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  input: {
    height: 44,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  wRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
