import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { getApiBaseUrl } from '../config/api';
import { colors } from '../theme/colors';

const mono = { fontFamily: 'monospace' as const };

type UiRole = 'infra' | 'tl' | 'admin';

export function LoginScreen() {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [uiRole, setUiRole] = useState<UiRole>('infra');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | undefined>(undefined);

  const onSubmit = async () => {
    setError(null);
    setErrorStatus(undefined);
    if (!username.trim() || !password.trim()) {
      setError('Enter username and password');
      return;
    }
    setLoading(true);
    const r = await login(username.trim(), password.trim());
    setLoading(false);
    if (r.error) {
      setError(r.error);
      setErrorStatus(r.status);
    }
  };

  const networkUnreachable =
    !!error && error.includes('Cannot reach API');
  const authRejected =
    errorStatus === 401 ||
    (error?.toLowerCase().includes('invalid credentials') ?? false);

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.inner}
      keyboardShouldPersistTaps="handled">
      {/* <View
        style={[
          styles.roleBadge,
          badgePurple ? styles.badgePurple : styles.badgeCyan,
        ]}>
        <Text style={[styles.roleBadgeText, badgePurple ? styles.purpleText : styles.cyanText]}>
          {badgePurple ? 'IT INFRA MANAGER' : 'TEAM LEAD'}
        </Text>
      </View> */}

      <View style={styles.logoWrap}>
        <View style={styles.logoInner}>
          <Image source={require('../image/icon.png')} style={styles.logoImage} />
        </View>
      </View>

      <Text style={styles.appName}>HHT · MGT</Text>
      <Text style={styles.tagline}>Warehouse Device Management System</Text>

      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerCaps}>SAP AUTH</Text>
        <View style={styles.dividerLine} />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>USER ID</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter User ID"
          placeholderTextColor={colors.textTertiary}
          autoCapitalize="none"
          value={username}
          onChangeText={setUsername}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>PASSWORD</Text>
        <TextInput
          style={styles.input}
          placeholder="Enter Password"
          placeholderTextColor={colors.textTertiary}
          secureTextEntry
          autoCorrect={false}
          value={password}
          onChangeText={setPassword}
        />
      </View>

      {__DEV__ ? (
        <Text style={styles.seedHint}>
          Dev: INFRA01 / infra123 · TL001 / tl123 · ADMIN01 / admin123. Server
          also accepts legacy names TL_MSA_001 / INFRA_MGR_01 if your DB still
          has them.
        </Text>
      ) : null}

      <View style={styles.roleCard}>
        <Text style={[styles.label, styles.labelPurple]}>LOGIN ROLE</Text>
        <View style={styles.roleRowThree}>
          <Pressable
            style={[
              styles.roleChipSmall,
              uiRole === 'infra' && styles.roleChipSelected,
            ]}
            onPress={() => setUiRole('infra')}>
            <Text
              style={[
                styles.roleChipTextSmall,
                uiRole === 'infra' && styles.roleChipTextSelected,
              ]}>
              IT Infra
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.roleChipSmall,
              uiRole === 'tl' && styles.roleChipSelected,
            ]}
            onPress={() => setUiRole('tl')}>
            <Text
              style={[
                styles.roleChipTextSmall,
                uiRole === 'tl' && styles.roleChipTextSelected,
              ]}>
              Team Lead
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.roleChipSmall,
              uiRole === 'admin' && styles.roleChipAdminSel,
            ]}
            onPress={() => setUiRole('admin')}>
            <Text
              style={[
                styles.roleChipTextSmall,
                uiRole === 'admin' && styles.roleChipTextSelected,
              ]}>
              Admin
            </Text>
          </Pressable>
        </View>
      </View>

      <Pressable
        style={[styles.signIn, loading && styles.signInDisabled]}
        onPress={onSubmit}
        disabled={loading}>
        <Text style={styles.signInText}>SIGN IN</Text>
      </Pressable>

      {loading ? (
        <ActivityIndicator color={colors.accentPurple} style={styles.spinner} />
      ) : null}

      {error ? (
        <View>
          <Text style={styles.error}>{error}</Text>
          {authRejected ? (
            <Text style={styles.reachOk}>
              Server is reachable — this is not a network error. Use username +
              password from the dev hint, or reset the DB.
            </Text>
          ) : null}
          {__DEV__ && authRejected ? (
            <Text style={styles.errorHint}>
              TL001 / tl123 · INFRA01 / infra123 (not 123). Reset: delete
              backend/hht.db, run python database.py in backend, restart Flask.
            </Text>
          ) : null}
        </View>
      ) : null}

      {__DEV__ ? (
        <>
          <Text style={styles.devApi}>API: {getApiBaseUrl()}</Text>
          {Platform.OS === 'android' && networkUnreachable ? (
            <Text style={styles.devApiHint}>
              Cannot reach server: run{' '}
              <Text style={styles.devApiMono}>adb reverse tcp:5000 tcp:5000</Text>{' '}
              then reload. Flask must be on this PC port 5000.
            </Text>
          ) : null}
        </>
      ) : null}

      <Text style={styles.version}>v1.0.0 · Secure Channel · TLS 1.3</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: colors.bgPrimary },
  inner: {
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 40,
    alignItems: 'center',
  },
  roleBadge: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 6,
    marginBottom: 32,
    borderWidth: 1,
  },
  badgePurple: {
    backgroundColor: colors.chipPurpleBg,
    borderColor: colors.borderPurple,
  },
  badgeCyan: {
    backgroundColor: 'rgba(0, 212, 255, 0.12)',
    borderColor: colors.borderCyan,
  },
  roleBadgeText: { fontSize: 10, letterSpacing: 2, ...mono },
  purpleText: { color: colors.accentPurple },
  cyanText: { color: colors.accentCyan },
  logoWrap: { marginBottom: 14 },
  logoInner: {
    width: 72,
    height: 72,
    borderRadius: 16,
    backgroundColor: colors.bgSurface3,
    borderWidth: 1,
    borderColor: colors.borderPurple,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoGlyph: {
    fontSize: 28,
    color: colors.accentPurple,
    fontWeight: '700',
  },
  appName: {
    fontSize: 13,
    letterSpacing: 2,
    color: colors.accentCyan,
    ...mono,
    marginBottom: 4,
  },
  tagline: {
    fontSize: 10,
    color: colors.textSecondary,
    marginBottom: 12,
  },
  devHint: {
    width: '100%',
    padding: 10,
    marginBottom: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.accentCyan,
    backgroundColor: 'rgba(0, 212, 255, 0.08)',
  },
  devHintText: {
    fontSize: 10,
    color: colors.accentCyan,
    lineHeight: 15,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginBottom: 16,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.borderCyan },
  dividerCaps: {
    paddingHorizontal: 10,
    fontSize: 9,
    letterSpacing: 1,
    color: colors.textTertiary,
    ...mono,
  },
  field: {
    width: '100%',
    backgroundColor: colors.bgSurface2,
    borderWidth: 1,
    borderColor: colors.borderCyan,
    borderRadius: 8,
    padding: 12,
    marginBottom: 10,
  },
  label: {
    fontSize: 9,
    letterSpacing: 1,
    color: colors.accentCyan,
    marginBottom: 4,
    textTransform: 'uppercase',
    ...mono,
  },
  labelPurple: { color: colors.accentPurple },
  input: {
    fontSize: 13,
    color: colors.textPrimary,
    padding: 0,
  },
  roleCard: {
    width: '100%',
    backgroundColor: colors.chipPurpleBg,
    borderWidth: 1,
    borderColor: colors.borderPurple,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  roleRow: { flexDirection: 'row', gap: 10 },
  roleRowThree: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  roleChipSmall: {
    flexGrow: 1,
    minWidth: '28%',
    paddingVertical: 10,
    borderRadius: 6,
    backgroundColor: colors.bgSurface,
    alignItems: 'center',
  },
  roleChipTextSmall: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  roleChipAdminSel: {
    backgroundColor: colors.accentWarn,
    borderWidth: 1,
    borderColor: colors.accentWarn,
  },
  roleChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: colors.bgSurface,
    alignItems: 'center',
  },
  roleChipSelected: {
    backgroundColor: colors.accentPurple,
  },
  roleChipText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  roleChipTextSelected: { color: colors.white },
  error: {
    color: colors.accentDanger,
    fontSize: 11,
    marginBottom: 8,
    alignSelf: 'stretch',
    textAlign: 'left',
    lineHeight: 16,
  },
  errorHint: {
    color: colors.textSecondary,
    fontSize: 10,
    marginBottom: 8,
    lineHeight: 15,
    alignSelf: 'stretch',
  },
  reachOk: {
    color: colors.accentGreen,
    fontSize: 11,
    marginBottom: 8,
    lineHeight: 16,
    alignSelf: 'stretch',
  },
  seedHint: {
    fontSize: 9,
    color: colors.accentWarn,
    ...mono,
    marginBottom: 10,
    lineHeight: 14,
    alignSelf: 'stretch',
  },
  devApi: {
    fontSize: 9,
    color: colors.textTertiary,
    ...mono,
    marginBottom: 4,
    alignSelf: 'stretch',
    textAlign: 'center',
  },
  devApiHint: {
    fontSize: 9,
    color: colors.textSecondary,
    marginBottom: 10,
    alignSelf: 'stretch',
    textAlign: 'center',
    lineHeight: 14,
  },
  devApiMono: {
    ...mono,
    color: colors.accentCyan,
    fontSize: 9,
  },
  signIn: {
    width: '100%',
    backgroundColor: colors.accentPurpleDark,
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 16,
  },
  signInDisabled: { opacity: 0.6 },
  signInText: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  spinner: { marginBottom: 8 },
  version: {
    marginTop: 16,
    fontSize: 9,
    color: colors.textTertiary,
    ...mono,
  },
  logoImage: {
    width: 100,
    height: 100,
  },
});
