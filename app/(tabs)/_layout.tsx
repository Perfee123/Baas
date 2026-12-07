import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Briefcase, Compass, Home, Mail, User } from 'lucide-react-native';
import { FloatingTabBar } from '@/components/ui/FloatingTabBar';
import { Colors } from '@/constants/theme';
import { useAppState } from '@/context/AppStateContext';
import { useLanguage } from '@/context/LanguageContext';

const TAB_ICONS: Record<string, typeof Home> = {
  index: Home,
  explore: Compass,
  bookings: Briefcase,
  chats: Mail,
  profile: User,
};

function CustomerTabBar(props: BottomTabBarProps) {
  const { unreadChatCount } = useAppState();
  return <FloatingTabBar {...props} icons={TAB_ICONS} badges={{ chats: unreadChatCount }} />;
}

export default function TabLayout() {
  const { t } = useLanguage();

  return (
    <Tabs
      tabBar={(props) => <CustomerTabBar {...props} />}
      detachInactiveScreens={false}
      screenOptions={{
        headerShown: false,
        lazy: false,
        freezeOnBlur: false,
        animation: 'none',
        sceneStyle: { backgroundColor: Colors.background },
      }}>
      <Tabs.Screen name="index" options={{ title: t('tabHome') }} />
      <Tabs.Screen name="explore" options={{ title: t('tabBrowse') }} />
      <Tabs.Screen name="bookings" options={{ title: t('tabBookings') }} />
      <Tabs.Screen name="chats" options={{ title: t('tabInbox') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabProfile') }} />
    </Tabs>
  );
}
