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

type Tab = 'Home' | 'Inventory' | 'Orders' | 'Approvals';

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
  const [tab, setTab] = useState<Tab>('Home');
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
      setTab('Home');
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
  }

  if (bootstrapping) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator size="large" color="#2563eb" />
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

  const tabs: Tab[] =
    user.role === 'OWNER' || user.role === 'ADMIN' || user.role === 'MANAGER'
      ? ['Home', 'Inventory', 'Orders', 'Approvals']
      : ['Home', 'Inventory', 'Orders'];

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
      <View style={styles.content}>
        <Text style={styles.screenTitle}>{tab}</Text>
        {tab === 'Home' ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Mobile companion ready</Text>
            <Text style={styles.cardBody}>
              Your session is secured with a rotating refresh token. Inventory,
              orders, and approvals will use the same authorized API scope as
              the web workspace.
            </Text>
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{tab} is coming next</Text>
            <Text style={styles.cardBody}>
              This MVP navigation stub is ready for the {tab.toLowerCase()} API
              flow. Server permissions remain the source of truth.
            </Text>
          </View>
        )}
      </View>
      <View style={styles.tabBar}>
        {tabs.map((item) => (
          <Pressable
            key={item}
            onPress={() => setTab(item)}
            style={[styles.tab, tab === item && styles.activeTab]}
          >
            <Text style={[styles.tabText, tab === item && styles.activeTabText]}>
              {item}
            </Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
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
  appContainer: { flex: 1, backgroundColor: '#f8fafc' },
  authCard: { width: '100%', maxWidth: 420, gap: 12 },
  authContainer: {
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#ffffff',
    borderColor: '#e2e8f0',
    borderRadius: 16,
    borderWidth: 1,
    gap: 10,
    padding: 20,
  },
  cardBody: { color: '#475569', fontSize: 15, lineHeight: 22 },
  cardTitle: { color: '#0f172a', fontSize: 18, fontWeight: '700' },
  centered: {
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    flex: 1,
    justifyContent: 'center',
  },
  content: { flex: 1, gap: 16, padding: 20 },
  demoLabel: { color: '#64748b', fontSize: 13, fontWeight: '600', marginTop: 8 },
  disabledButton: { opacity: 0.55 },
  eyebrow: { color: '#2563eb', fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
  greeting: { color: '#0f172a', fontSize: 20, fontWeight: '700' },
  header: {
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderBottomColor: '#e2e8f0',
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  input: {
    backgroundColor: '#ffffff',
    borderColor: '#cbd5e1',
    borderRadius: 10,
    borderWidth: 1,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  organization: { color: '#64748b', fontSize: 13, marginTop: 2 },
  personaButton: {
    borderColor: '#bfdbfe',
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  personaButtonText: { color: '#1d4ed8', fontSize: 13, fontWeight: '600' },
  personas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryButton: {
    alignItems: 'center',
    backgroundColor: '#2563eb',
    borderRadius: 10,
    marginTop: 4,
    paddingVertical: 14,
  },
  primaryButtonText: { color: '#ffffff', fontSize: 16, fontWeight: '700' },
  screenTitle: { color: '#0f172a', fontSize: 28, fontWeight: '800' },
  signOutButton: { padding: 8 },
  signOutText: { color: '#2563eb', fontSize: 14, fontWeight: '700' },
  subtitle: { color: '#64748b', fontSize: 16, marginBottom: 8 },
  tab: { alignItems: 'center', flex: 1, paddingVertical: 12 },
  tabBar: {
    backgroundColor: '#ffffff',
    borderTopColor: '#e2e8f0',
    borderTopWidth: 1,
    flexDirection: 'row',
  },
  tabText: { color: '#64748b', fontSize: 12, fontWeight: '600' },
  title: { color: '#0f172a', fontSize: 32, fontWeight: '800' },
  activeTab: { borderTopColor: '#2563eb', borderTopWidth: 2 },
  activeTabText: { color: '#2563eb' },
});
