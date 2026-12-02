import React, { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  Search,
  Send,
} from 'lucide-react-native';
import { Colors, Radii, Spacing, Typography } from '@/constants/theme';

interface ChatThread {
  id: string;
  workerName: string;
  role: string;
  avatarUrl: string;
  lastMessage: string;
  time: string;
  unread: number;
  status: 'active' | 'completed';
  etaText?: string;
}

const INITIAL_THREADS: ChatThread[] = [
  {
    id: 't-1',
    workerName: 'Saman Kumara',
    role: 'Master Electrician',
    avatarUrl:
      'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?auto=format&fit=crop&w=400&q=80',
    lastMessage: 'Sent an approval request for MCB breaker replacement.',
    time: '10:52 AM',
    unread: 1,
    status: 'active',
    etaText: 'Arriving in 15 mins',
  },
  {
    id: 't-2',
    workerName: 'Dinesh Karunaratne',
    role: 'AC Technician',
    avatarUrl:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=400&q=80',
    lastMessage: 'I will bring R32 refrigerant gauge tomorrow morning.',
    time: 'Yesterday',
    unread: 0,
    status: 'active',
  },
  {
    id: 't-3',
    workerName: 'Nimal Jayawardena',
    role: 'Master Plumber',
    avatarUrl:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
    lastMessage: 'Thanks for the review! Reach out anytime.',
    time: 'Mon',
    unread: 0,
    status: 'completed',
  },
];

export default function ChatsScreen() {
  const insets = useSafeAreaInsets();
  const [segment, setSegment] = useState<'active' | 'completed'>('active');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeThread, setActiveThread] = useState<ChatThread | null>(null);
  const [approvalDecision, setApprovalDecision] = useState<'pending' | 'approved' | 'declined'>(
    'pending'
  );
  const [draft, setDraft] = useState('');
  const [sentMessages, setSentMessages] = useState<string[]>([]);

  const visibleThreads = INITIAL_THREADS.filter((t) => {
    if (t.status !== segment) return false;
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return t.workerName.toLowerCase().includes(q) || t.lastMessage.toLowerCase().includes(q);
  });

  const activeJob = INITIAL_THREADS.find((t) => t.status === 'active' && t.etaText);

  const handleSend = () => {
    const clean = draft.trim();
    if (!clean) return;
    setSentMessages((prev) => [...prev, clean]);
    setDraft('');
  };

  return (
    <View style={[styles.safeArea, { paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 110 }]}
        showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <Text style={styles.heading}>Chats</Text>
          <Pressable
            onPress={() => setSearchOpen((prev) => !prev)}
            style={styles.searchBtn}
            hitSlop={8}>
            <Search size={18} color={Colors.textPrimary} strokeWidth={2} />
          </Pressable>
        </View>

        {searchOpen ? (
          <View style={styles.searchInputWrap}>
            <Search size={16} color={Colors.textSecondary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search conversations..."
              placeholderTextColor={Colors.textTertiary}
              cursorColor={Colors.textPrimary}
              selectionColor="rgba(17, 24, 39, 0.22)"
              style={styles.searchInput}
            />
          </View>
        ) : null}

        <View style={styles.segmented}>
          <Pressable
            onPress={() => setSegment('active')}
            style={[styles.segmentPill, segment === 'active' && styles.segmentPillActive]}>
            <Text
              style={[
                styles.segmentText,
                segment === 'active' && styles.segmentTextActive,
              ]}>
              Active
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setSegment('completed')}
            style={[styles.segmentPill, segment === 'completed' && styles.segmentPillActive]}>
            <Text
              style={[
                styles.segmentText,
                segment === 'completed' && styles.segmentTextActive,
              ]}>
              Completed
            </Text>
          </Pressable>
        </View>

        {segment === 'active' && activeJob ? (
          <Pressable
            onPress={() => setActiveThread(activeJob)}
            style={styles.liveCard}>
            <View style={styles.liveTop}>
              <View style={styles.liveEyebrowRow}>
                <Clock size={13} color={Colors.textSecondary} />
                <Text style={styles.liveEyebrow}>HAPPENING NOW</Text>
              </View>
              <View style={styles.inProgressPill}>
                <Text style={styles.inProgressText}>IN PROGRESS</Text>
              </View>
            </View>

            <View style={styles.liveWorkerRow}>
              <Image source={{ uri: activeJob.avatarUrl }} style={styles.liveAvatar} />
              <View style={styles.liveWorkerMeta}>
                <Text style={styles.liveName}>{activeJob.workerName}</Text>
                <Text style={styles.liveRole}>{activeJob.role}</Text>
              </View>
            </View>

            <View style={styles.etaBox}>
              <View style={styles.etaDot} />
              <Text style={styles.etaText}>{activeJob.etaText}</Text>
            </View>
          </Pressable>
        ) : null}

        <Text style={styles.sectionTitle}>Messages</Text>

        <View style={styles.threadList}>
          {visibleThreads.map((thread) => (
            <Pressable
              key={thread.id}
              onPress={() => setActiveThread(thread)}
              style={styles.threadRow}>
              <Image source={{ uri: thread.avatarUrl }} style={styles.threadAvatar} />
              <View style={styles.threadMeta}>
                <View style={styles.threadTopLine}>
                  <Text style={styles.threadName}>{thread.workerName}</Text>
                  <Text style={styles.threadTime}>{thread.time}</Text>
                </View>
                <View style={styles.threadBottomLine}>
                  <Text numberOfLines={1} style={styles.threadPreview}>
                    {thread.lastMessage}
                  </Text>
                  {thread.unread > 0 ? (
                    <View style={styles.unreadBadge}>
                      <Text style={styles.unreadText}>{thread.unread}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      {/* In-Chat Conversation & Approval Card Modal */}
      <Modal
        visible={activeThread !== null}
        animationType="slide"
        onRequestClose={() => setActiveThread(null)}>
        <KeyboardAvoidingView
          style={[styles.chatRoot, { paddingTop: insets.top }]}
          behavior={Platform.OS === 'ios' ? 'padding' : 'padding'}>
          <View style={styles.chatHeader}>
            <Pressable
              onPress={() => setActiveThread(null)}
              style={styles.chatBackBtn}
              hitSlop={8}>
              <ArrowLeft size={20} color={Colors.textPrimary} />
            </Pressable>
            {activeThread ? (
              <View style={styles.chatHeaderCenter}>
                <Image source={{ uri: activeThread.avatarUrl }} style={styles.chatHeaderAvatar} />
                <View>
                  <Text style={styles.chatHeaderName}>{activeThread.workerName}</Text>
                  <Text style={styles.chatHeaderRole}>{activeThread.role}</Text>
                </View>
              </View>
            ) : null}
            <View style={{ width: 40 }} />
          </View>

          <ScrollView
            style={styles.chatMessages}
            contentContainerStyle={styles.chatMessagesContent}
            showsVerticalScrollIndicator={false}>
            <View style={styles.bubbleIncoming}>
              <Text style={styles.bubbleIncomingText}>
                Hello! I received your booking. Sending over the material estimate for approval.
              </Text>
            </View>

            <View style={styles.approvalCard}>
              <View style={styles.approvalHeader}>
                <FileText size={16} color={Colors.textPrimary} strokeWidth={2} />
                <Text style={styles.approvalTitle}>Approval Request</Text>
              </View>

              <View style={styles.approvalLine}>
                <Text style={styles.approvalKey}>Base Hourly Rate</Text>
                <Text style={styles.approvalVal}>LKR 2,200/hr</Text>
              </View>
              <View style={styles.approvalLine}>
                <Text style={styles.approvalKey}>Optional Materials</Text>
                <Text style={styles.approvalVal}>LKR 850 (MCB Breaker)</Text>
              </View>

              {approvalDecision === 'pending' ? (
                <View style={styles.approvalActions}>
                  <Pressable
                    onPress={() => setApprovalDecision('declined')}
                    style={styles.denyBtn}>
                    <Text style={styles.denyText}>Decline</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setApprovalDecision('approved')}
                    style={styles.approveBtn}>
                    <Text style={styles.approveText}>Approve</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.decisionPill}>
                  <CheckCircle2
                    size={15}
                    color={approvalDecision === 'approved' ? Colors.success : Colors.error}
                  />
                  <Text style={styles.decisionText}>
                    {approvalDecision === 'approved' ? 'Approved' : 'Declined'}
                  </Text>
                </View>
              )}
            </View>

            {sentMessages.map((msg, idx) => (
              <View key={idx} style={styles.bubbleOutgoing}>
                <Text style={styles.bubbleOutgoingText}>{msg}</Text>
              </View>
            ))}
          </ScrollView>

          <View
            style={[
              styles.composerRow,
              { paddingBottom: Math.max(12, insets.bottom + 8) },
            ]}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Type a message..."
              placeholderTextColor={Colors.textTertiary}
              cursorColor={Colors.textPrimary}
              selectionColor="rgba(17, 24, 39, 0.22)"
              style={styles.composerInput}
            />
            <Pressable onPress={handleSend} style={styles.sendBtn}>
              <Send size={17} color={Colors.textInverse} strokeWidth={2.1} />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.lg,
  },
  heading: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: 30,
    color: Colors.textPrimary,
    letterSpacing: -0.7,
  },
  searchBtn: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    height: 46,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  searchInput: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  segmented: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.xl,
  },
  segmentPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radii.pill,
    alignItems: 'center',
  },
  segmentPillActive: {
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  segmentText: {
    fontFamily: Typography.fonts.bodyMedium,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  segmentTextActive: {
    fontFamily: Typography.fonts.bodySemiBold,
    color: Colors.textPrimary,
  },
  liveCard: {
    borderRadius: Radii.cardLg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    padding: Spacing.lg,
    marginBottom: Spacing.xxl,
  },
  liveTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  liveEyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  liveEyebrow: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: Colors.textSecondary,
  },
  inProgressPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.accent,
  },
  inProgressText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 10,
    color: Colors.textInverse,
    letterSpacing: 0.5,
  },
  liveWorkerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  liveAvatar: {
    width: 48,
    height: 48,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSecondary,
  },
  liveWorkerMeta: {
    flex: 1,
  },
  liveName: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  liveRole: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  etaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    borderRadius: Radii.input,
    backgroundColor: Colors.surfaceSecondary,
  },
  etaDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.success,
  },
  etaText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  sectionTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.h3,
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  threadList: {
    gap: Spacing.md,
  },
  threadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  threadAvatar: {
    width: 52,
    height: 52,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSecondary,
  },
  threadMeta: {
    flex: 1,
    gap: 4,
  },
  threadTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  threadName: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  threadTime: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  threadBottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  threadPreview: {
    flex: 1,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textSecondary,
  },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: 11,
    color: Colors.textInverse,
  },
  chatRoot: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  chatBackBtn: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatHeaderCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  chatHeaderAvatar: {
    width: 36,
    height: 36,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceSecondary,
  },
  chatHeaderName: {
    fontFamily: Typography.fonts.headingSemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  chatHeaderRole: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  chatMessages: {
    flex: 1,
  },
  chatMessagesContent: {
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  bubbleIncoming: {
    alignSelf: 'flex-start',
    maxWidth: '82%',
    backgroundColor: Colors.surfaceSecondary,
    borderRadius: Radii.card,
    padding: Spacing.md,
  },
  bubbleIncomingText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
  approvalCard: {
    borderRadius: Radii.cardLg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  approvalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: 4,
  },
  approvalTitle: {
    fontFamily: Typography.fonts.headingBold,
    fontSize: Typography.sizes.body,
    color: Colors.textPrimary,
  },
  approvalLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  approvalKey: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.caption,
    color: Colors.textSecondary,
  },
  approvalVal: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  approvalActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  denyBtn: {
    flex: 1,
    height: 42,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  denyText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  approveBtn: {
    flex: 1,
    height: 42,
    borderRadius: Radii.pill,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  approveText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.callout,
    color: Colors.textInverse,
  },
  decisionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  decisionText: {
    fontFamily: Typography.fonts.bodySemiBold,
    fontSize: Typography.sizes.caption,
    color: Colors.textPrimary,
  },
  bubbleOutgoing: {
    alignSelf: 'flex-end',
    maxWidth: '82%',
    backgroundColor: Colors.accent,
    borderRadius: Radii.card,
    padding: Spacing.md,
  },
  bubbleOutgoingText: {
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textInverse,
    lineHeight: 20,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  composerInput: {
    flex: 1,
    height: 46,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceSecondary,
    paddingHorizontal: Spacing.lg,
    fontFamily: Typography.fonts.bodyRegular,
    fontSize: Typography.sizes.callout,
    color: Colors.textPrimary,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
