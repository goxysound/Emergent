import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, Image, ScrollView, Alert } from 'react-native';
import { useAuth } from '../src/AuthContext';
import { COLORS, SPACING, RADIUS } from '../src/theme';
import { useRouter } from 'expo-router';

export default function Login() {
  const [email, setEmail] = useState('rep@fmcg.com');
  const [password, setPassword] = useState('rep12345');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { login } = useAuth();
  const router = useRouter();

  const handleLogin = async () => {
    if (!email || !password) {
      setError('Please enter email and password');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await login(email.trim(), password);
      router.replace('/(tabs)/dashboard');
    } catch (e: any) {
      const detail = e?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const fillCreds = (r: string) => {
    if (r === 'admin') { setEmail('admin@fmcg.com'); setPassword('admin123'); }
    if (r === 'manager') { setEmail('manager@fmcg.com'); setPassword('manager123'); }
    if (r === 'rep') { setEmail('rep@fmcg.com'); setPassword('rep12345'); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: COLORS.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Image
          source={{ uri: 'https://static.prod-images.emergentagent.com/jobs/84941724-c01f-4f16-bbb6-7ec886d9ea91/images/cd00b806a98d39c9934fe4aed411af4ca036d572c919fdc900f7c43ac6bf3a76.png' }}
          style={styles.hero}
          resizeMode="cover"
        />
        <View style={styles.card}>
          <Text style={styles.brand} testID="login-brand">FMCG Field</Text>
          <Text style={styles.title} testID="login-title">Welcome back</Text>
          <Text style={styles.subtitle}>Sign in to your sales workspace</Text>

          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="you@company.com"
            placeholderTextColor="#A1A1AA"
            testID="login-email-input"
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••••"
            placeholderTextColor="#A1A1AA"
            testID="login-password-input"
          />

          {error ? <Text style={styles.error} testID="login-error">{error}</Text> : null}

          <TouchableOpacity style={[styles.btn, loading && { opacity: 0.6 }]} onPress={handleLogin} disabled={loading} testID="login-submit-button">
            <Text style={styles.btnText}>{loading ? 'Signing in…' : 'Sign In'}</Text>
          </TouchableOpacity>

          <View style={styles.quickRow}>
            <Text style={styles.quickLabel}>Quick login:</Text>
            <TouchableOpacity onPress={() => fillCreds('admin')} testID="quick-admin"><Text style={styles.quickLink}>Admin</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => fillCreds('manager')} testID="quick-manager"><Text style={styles.quickLink}>Manager</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => fillCreds('rep')} testID="quick-rep"><Text style={styles.quickLink}>Sales Rep</Text></TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, justifyContent: 'center', padding: SPACING.md, backgroundColor: COLORS.background },
  hero: { width: '100%', height: 180, borderRadius: RADIUS.lg, marginBottom: SPACING.lg },
  card: { backgroundColor: COLORS.surfaceElevated, padding: SPACING.lg, borderRadius: RADIUS.xl, borderWidth: 1, borderColor: COLORS.border },
  brand: { fontSize: 14, fontWeight: '700', color: COLORS.primary, letterSpacing: 1.5, marginBottom: 8 },
  title: { fontSize: 28, fontWeight: '800', color: COLORS.textPrimary, marginBottom: 4 },
  subtitle: { fontSize: 14, color: COLORS.textSecondary, marginBottom: SPACING.lg },
  label: { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary, marginBottom: 6, marginTop: 8 },
  input: { height: 48, borderRadius: RADIUS.md, backgroundColor: COLORS.surface, paddingHorizontal: 14, fontSize: 16, color: COLORS.textPrimary, borderWidth: 1, borderColor: COLORS.border },
  btn: { marginTop: SPACING.lg, height: 52, backgroundColor: COLORS.primary, borderRadius: RADIUS.md, justifyContent: 'center', alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  error: { color: COLORS.danger, marginTop: SPACING.sm, fontSize: 13 },
  quickRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: SPACING.md, flexWrap: 'wrap', gap: 12 },
  quickLabel: { color: COLORS.textSecondary, fontSize: 12 },
  quickLink: { color: COLORS.primary, fontSize: 12, fontWeight: '600', textDecorationLine: 'underline' },
});
