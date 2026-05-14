import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '../../src/AuthContext';
import { COLORS, SPACING, RADIUS } from '../../src/theme';
import { LogOut, User as UserIcon, Mail, Shield, ClipboardCheck, ListChecks, ChevronRight } from 'lucide-react-native';

export default function Profile() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const canManage = user?.role === 'admin' || user?.role === 'manager';

  const confirmLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: async () => { await logout(); router.replace('/login'); } },
    ]);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={{ padding: SPACING.md }}>
        <Text style={styles.title} testID="profile-title">Profile</Text>

        <View style={styles.hero}>
          <View style={styles.avatar}><UserIcon color={COLORS.primary} size={32} /></View>
          <Text style={styles.name} testID="profile-name">{user?.name}</Text>
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>{user?.role?.replace('_', ' ').toUpperCase()}</Text>
          </View>
        </View>

        <View style={styles.info}>
          <View style={styles.infoRow}>
            <Mail color={COLORS.textSecondary} size={18} />
            <View>
              <Text style={styles.infoLabel}>Email</Text>
              <Text style={styles.infoValue}>{user?.email}</Text>
            </View>
          </View>
          <View style={styles.infoRow}>
            <Shield color={COLORS.textSecondary} size={18} />
            <View>
              <Text style={styles.infoLabel}>Access Level</Text>
              <Text style={styles.infoValue}>{user?.role?.replace('_', ' ')}</Text>
            </View>
          </View>
        </View>

        {canManage && (
          <TouchableOpacity style={styles.adminLink} onPress={() => router.push('/admin/planograms')} testID="profile-admin-planograms">
            <View style={styles.adminIcon}><ClipboardCheck color={COLORS.primary} size={18} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.adminLabel}>Manage Planograms</Text>
              <Text style={styles.adminDesc}>Create, assign and remove planograms</Text>
            </View>
            <ChevronRight color={COLORS.textSecondary} size={20} />
          </TouchableOpacity>
        )}

        {canManage && (
          <TouchableOpacity style={styles.adminLink} onPress={() => router.push('/admin/questionnaires')} testID="profile-admin-questionnaires">
            <View style={styles.adminIcon}><ListChecks color={COLORS.primary} size={18} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.adminLabel}>Manage Questionnaires</Text>
              <Text style={styles.adminDesc}>Build surveys and assign to stores</Text>
            </View>
            <ChevronRight color={COLORS.textSecondary} size={20} />
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.logoutBtn} onPress={confirmLogout} testID="profile-logout">
          <LogOut color={COLORS.danger} size={18} />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  title: { fontSize: 24, fontWeight: '800', color: COLORS.textPrimary, marginBottom: SPACING.lg },
  hero: { alignItems: 'center', gap: 10, padding: SPACING.lg, backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 20, fontWeight: '800', color: COLORS.textPrimary },
  rolePill: { backgroundColor: '#EEF2FF', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 4 },
  roleText: { fontSize: 11, color: COLORS.primary, fontWeight: '700' },
  info: { marginTop: SPACING.md, backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border, padding: SPACING.md, gap: 16 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  infoLabel: { fontSize: 11, color: COLORS.textSecondary },
  infoValue: { fontSize: 14, color: COLORS.textPrimary, fontWeight: '600', marginTop: 2 },
  logoutBtn: { marginTop: SPACING.lg, height: 52, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.danger, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  logoutText: { color: COLORS.danger, fontSize: 15, fontWeight: '700' },
  adminLink: { marginTop: SPACING.md, flexDirection: 'row', alignItems: 'center', gap: 12, padding: SPACING.md, backgroundColor: COLORS.surfaceElevated, borderRadius: RADIUS.lg, borderWidth: 1, borderColor: COLORS.border },
  adminIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#EEF2FF', alignItems: 'center', justifyContent: 'center' },
  adminLabel: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  adminDesc: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
});
