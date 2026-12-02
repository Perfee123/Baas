import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CalendarCheck, MapPin } from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBanner } from '@/components/ui/StatusBanner';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import type { Job } from '@/types/database';
import { formatLkr } from '@/utils/validation';

export default function BookingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    setError(null);
    if (!user?.id) {
      setJobs([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    try {
      const { data, error: fetchError } = await supabase
        .from('jobs')
        .select('*')
        .eq('customer_id', user.id)
        .order('created_at', { ascending: false });

      if (fetchError) {
        setJobs([]);
      } else {
        setJobs((data as Job[]) ?? []);
      }
    } catch {
      setJobs([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  return (
    <View style={[styles.safeArea, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 110 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              void loadJobs();
            }}
            tintColor={Colors.accent}
          />
        }>
        <Text style={styles.heading}>My Jobs</Text>
        <Text style={styles.subheading}>
          Track active bookings, approvals, and past invoices.
        </Text>

        {error ? (
          <View style={styles.bannerWrap}>
            <StatusBanner message={error} tone="error" />
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loaderWrap}>
            <ActivityIndicator size="large" color={Colors.accent} />
          </View>
        ) : jobs.length === 0 ? (
          <Card surface="secondary" radius="lg" padding="lg" style={styles.emptyCard}>
            <View style={styles.iconBadge}>
              <CalendarCheck size={28} color={Colors.accent} strokeWidth={2} />
            </View>
            <Text style={styles.emptyTitle}>No jobs booked yet</Text>
            <Text style={styles.emptyBody}>
              Find a verified electrician, plumber, or AC technician near you to get started.
            </Text>
            <Button
              label="Explore Professionals"
              onPress={() => router.push('/(tabs)')}
              style={styles.ctaBtn}
            />
          </Card>
        ) : (
          <View style={styles.list}>
            {jobs.map((job) => (
              <Card key={job.id} surface="primary" radius="lg" padding="lg">
                <View style={styles.jobHeader}>
                  <Text style={styles.jobTitle}>{job.title}</Text>
                  <View style={styles.statusPill}>
                    <Text style={styles.statusText}>{job.status.replace(/_/g, ' ')}</Text>
                  </View>
                </View>
                <Text style={styles.jobDesc} numberOfLines={2}>
                  {job.description}
                </Text>
                <View style={styles.jobFooter}>
                  <Text style={styles.jobRate}>
                    {formatLkr(Number(job.hourly_rate_lkr))}/hr
                  </Text>
                  <View style={styles.addressChip}>
                    <MapPin size={12} color={Colors.textSecondary} />
                    <Text numberOfLines={1} style={styles.jobAddress}>
                      {job.address}
                    </Text>
                  </View>
                </View>
              </Card>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
  },
  heading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 30,
    color: Colors.textPrimary,
    letterSpacing: -0.7,
  },
  subheading: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.body,
    color: Colors.textSecondary,
    lineHeight: 22,
    marginTop: 4,
    marginBottom: Spacing.xl,
  },
  bannerWrap: {
    marginBottom: Spacing.lg,
  },
  loaderWrap: {
    paddingVertical: Spacing.xxxl,
    alignItems: 'center',
  },
  emptyCard: {
    alignItems: 'center',
    padding: Spacing.xxl,
  },
  iconBadge: {
    width: 60,
    height: 60,
    borderRadius: Radii.card,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  emptyTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
  },
  emptyBody: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: Spacing.xs,
  },
  ctaBtn: {
    marginTop: Spacing.xl,
  },
  list: {
    gap: Spacing.md,
  },
  jobHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  jobTitle: {
    flex: 1,
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  statusPill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statusText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.textPrimary,
    textTransform: 'capitalize',
  },
  jobDesc: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
    marginTop: Spacing.xs,
  },
  jobFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: Spacing.md,
  },
  jobRate: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  addressChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  jobAddress: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    flexShrink: 1,
  },
});
