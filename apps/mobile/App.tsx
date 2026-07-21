import type { AuthUser, LoginInput } from '@repo/types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { mobileAuthApi } from './src/api/client';
import { clearSession, saveRefreshToken, setAccessToken } from './src/auth/session';
import {
  type AppScreen,
  type MoreDestination,
  type PrimaryTab,
  primaryTabsForRole,
} from './src/navigation/role-nav';
import { ApprovalDetailScreen, ApprovalsScreen } from './src/screens/ApprovalsScreen';
import { BranchesScreen } from './src/screens/BranchesScreen';
import {
  CustomerDetailScreen,
  CustomersScreen,
} from './src/screens/CustomersScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { InventoryScreen } from './src/screens/InventoryScreen';
import { MoreScreen } from './src/screens/MoreScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import { OrderDetailScreen, OrdersScreen } from './src/screens/OrdersScreen';
import {
  CategoriesScreen,
  ProductDetailScreen,
  ProductsScreen,
} from './src/screens/ProductsScreen';
import { colors } from './src/theme';

const personas = [
  { label: 'Owner', email: 'demo@example.com' },
  { label: 'Admin', email: 'admin@example.com' },
  { label: 'Manager', email: 'manager@example.com' },
  { label: 'Staff', email: 'staff@example.com' },
] as const;

function AppContent() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [bootstrapping, setBootstrapping] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [screen, setScreen] = useState<AppScreen>({ name: 'tab', tab: 'Home' });
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organizationSlug, setOrganizationSlug] = useState('');

  useEffect(() => {
    void (async () => {
      try {
        setUser(await mobileAuthApi.me());
      } catch {
        await clearSession();
      } finally {
        setBootstrapping(false);
      }
    })();
  }, []);

  async function signIn() {
    if (!email.trim() || !password) {
      Alert.alert('Email and password are required');
      return;
    }

    setSubmitting(true);
    try {
      const input: LoginInput = {
        email: email.trim(),
        password,
        ...(organizationSlug.trim()
          ? { organizationSlug: organizationSlug.trim() }
          : {}),
      };
      const session = await mobileAuthApi.login(input);
      setAccessToken(session.tokens.accessToken);
      await saveRefreshToken(session.refreshToken);
      setUser(await mobileAuthApi.me());
      setScreen({ name: 'tab', tab: 'Home' });
    } catch (error) {
      Alert.alert(
        'Unable to sign in',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function signOut() {
    try {
      await mobileAuthApi.logout();
    } catch {
      await clearSession();
    }
    setUser(null);
    setScreen({ name: 'tab', tab: 'Home' });
  }

  function goTab(tab: PrimaryTab) {
    setScreen({ name: 'tab', tab });
  }

  function openMoreItem(item: MoreDestination) {
    setScreen({ name: 'moreItem', item });
  }

  function backToMore() {
    setScreen({ name: 'tab', tab: 'More' });
  }

  if (bootstrapping) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.authContainer}>
        <StatusBar style="dark" />
        <View style={styles.authCard}>
          <Text style={styles.eyebrow}>BUSINESS OPS</Text>
          <Text style={styles.title}>Sign in</Text>
          <Text style={styles.subtitle}>Access your operations workspace.</Text>
          <TextInput
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            onChangeText={setEmail}
            placeholder="Email"
            style={styles.input}
            value={email}
          />
          <TextInput
            autoComplete="current-password"
            onChangeText={setPassword}
            placeholder="Password"
            secureTextEntry
            style={styles.input}
            value={password}
          />
          <TextInput
            autoCapitalize="none"
            onChangeText={setOrganizationSlug}
            placeholder="Organization slug (optional)"
            style={styles.input}
            value={organizationSlug}
          />
          <Pressable
            disabled={submitting}
            onPress={() => void signIn()}
            style={[styles.primaryButton, submitting && styles.disabledButton]}
          >
            <Text style={styles.primaryButtonText}>
              {submitting ? 'Signing in…' : 'Sign in'}
            </Text>
          </Pressable>
          <Text style={styles.demoLabel}>Demo personas</Text>
          <View style={styles.personas}>
            {personas.map((persona) => (
              <Pressable
                key={persona.label}
                onPress={() => {
                  setEmail(persona.email);
                  setPassword('Demo1234!');
                  setOrganizationSlug('abc-distribution');
                }}
                style={styles.personaButton}
              >
                <Text style={styles.personaButtonText}>{persona.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const tabs = primaryTabsForRole(user.role);
  const activeTab = screen.name === 'tab' ? screen.tab : undefined;

  return (
    <SafeAreaView style={styles.appContainer}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Hello, {user.firstName}</Text>
          <Text style={styles.organization}>{user.organization.name}</Text>
        </View>
        <Pressable onPress={() => void signOut()} style={styles.signOutButton}>
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>
      </View>

      <View style={styles.content}>{renderScreen()}</View>

      <View style={styles.tabBar}>
        {tabs.map((item) => (
          <Pressable
            key={item}
            onPress={() => goTab(item)}
            style={[styles.tab, activeTab === item && styles.activeTab]}
          >
            <Text
              style={[styles.tabText, activeTab === item && styles.activeTabText]}
            >
              {item}
            </Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );

  function renderScreen() {
    switch (screen.name) {
      case 'orderDetail':
        return (
          <OrderDetailScreen
            onBack={() => goTab('Orders')}
            orderId={screen.orderId}
          />
        );
      case 'approvalDetail':
        return (
          <ApprovalDetailScreen
            onBack={() => goTab('Approvals')}
            requestId={screen.requestId}
          />
        );
      case 'productDetail':
        return (
          <ProductDetailScreen
            onBack={() => openMoreItem('Products')}
            productId={screen.productId}
          />
        );
      case 'customerDetail':
        return (
          <CustomerDetailScreen
            onBack={() => openMoreItem('Customers')}
            customerId={screen.customerId}
          />
        );
      case 'moreItem':
        switch (screen.item) {
          case 'Products':
            return (
              <ProductsScreen
                onBack={backToMore}
                onOpenProduct={(productId) =>
                  setScreen({ name: 'productDetail', productId })
                }
              />
            );
          case 'Customers':
            return (
              <CustomersScreen
                onBack={backToMore}
                onOpenCustomer={(customerId) =>
                  setScreen({ name: 'customerDetail', customerId })
                }
              />
            );
          case 'Branches':
            return <BranchesScreen onBack={backToMore} />;
          case 'Notifications':
            return <NotificationsScreen onBack={backToMore} />;
          case 'Categories':
            return <CategoriesScreen onBack={backToMore} />;
        }
        break;
      case 'tab':
        switch (screen.tab) {
          case 'Home':
            return (
              <HomeScreen
                onNavigateTab={goTab}
                onOpenMoreItem={openMoreItem}
                user={user!}
              />
            );
          case 'Inventory':
            return <InventoryScreen user={user!} />;
          case 'Orders':
            return (
              <OrdersScreen
                onOpenOrder={(orderId) =>
                  setScreen({ name: 'orderDetail', orderId })
                }
              />
            );
          case 'Approvals':
            return (
              <ApprovalsScreen
                onOpenRequest={(requestId) =>
                  setScreen({ name: 'approvalDetail', requestId })
                }
              />
            );
          case 'More':
            return <MoreScreen onOpenItem={openMoreItem} />;
        }
    }
    return null;
  }
}

export default function App() {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={queryClient}>
      <AppContent />
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  activeTab: { borderTopColor: colors.primary, borderTopWidth: 2 },
  activeTabText: { color: colors.primary },
  appContainer: { backgroundColor: colors.bg, flex: 1 },
  authCard: { gap: 12, maxWidth: 420, width: '100%' },
  authContainer: {
    alignItems: 'center',
    backgroundColor: colors.bg,
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  centered: {
    alignItems: 'center',
    backgroundColor: colors.bg,
    flex: 1,
    justifyContent: 'center',
  },
  content: { flex: 1, paddingHorizontal: 20, paddingTop: 12 },
  demoLabel: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '600',
    marginTop: 8,
  },
  disabledButton: { opacity: 0.55 },
  eyebrow: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  greeting: { color: colors.text, fontSize: 20, fontWeight: '700' },
  header: {
    alignItems: 'center',
    backgroundColor: colors.card,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  input: {
    backgroundColor: colors.card,
    borderColor: colors.borderStrong,
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  organization: { color: colors.muted, fontSize: 13, marginTop: 2 },
  personaButton: {
    borderColor: colors.primarySoft,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  personaButtonText: {
    color: colors.primaryText,
    fontSize: 13,
    fontWeight: '600',
  },
  personas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: colors.primary,
    borderRadius: 10,
    marginTop: 4,
    paddingVertical: 14,
  },
  primaryButtonText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  signOutButton: { padding: 8 },
  signOutText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  subtitle: { color: colors.muted, fontSize: 16, marginBottom: 8 },
  tab: { alignItems: 'center', flex: 1, paddingVertical: 12 },
  tabBar: {
    backgroundColor: colors.card,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    flexDirection: 'row',
  },
  tabText: { color: colors.muted, fontSize: 11, fontWeight: '600' },
  title: { color: colors.text, fontSize: 32, fontWeight: '800' },
});
