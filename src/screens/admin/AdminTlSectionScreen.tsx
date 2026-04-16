import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  adminPatchTeamLead,
  fetchSections,
  type SectionRow,
} from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { AdminStackParamList } from '../../navigation/types';
import { colors } from '../../theme/colors';
import { ScreenScroll } from '../../components/ScreenScroll';

type Props = NativeStackScreenProps<AdminStackParamList, 'AdminTlSection'>;

type Selection =
  | { ready: false }
  | { ready: true; sectionId: string | null };

export function AdminTlSectionScreen({ route, navigation }: Props) {
  const { tlId, tlName, currentSectionId } = route.params;
  const { token } = useAuth();
  const [sections, setSections] = useState<SectionRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      if (!token) {
        return;
      }
      const r = await fetchSections(token);
      if (r.ok) {
        setSections(r.data);
      }
    })();
  }, [token]);

  const selection = useMemo((): Selection => {
    const p = currentSectionId;
    if (p !== undefined && p !== null && String(p).length > 0) {
      return { ready: true, sectionId: String(p) };
    }
    if (p === null || p === '') {
      return { ready: true, sectionId: null };
    }
    if (sections.length === 0) {
      return { ready: false };
    }
    const hit = sections.find(s => s.team_lead_id === tlId);
    return { ready: true, sectionId: hit?.id ?? null };
  }, [currentSectionId, sections, tlId]);

  const pick = async (sid: string | null) => {
    if (!token) {
      return;
    }
    setLoading(true);
    const r = await adminPatchTeamLead(token, tlId, { section_id: sid });
    setLoading(false);
    if (r.ok) {
      Alert.alert('Updated', r.message ?? 'Section assigned');
      navigation.goBack();
    } else {
      Alert.alert('Error', r.message);
    }
  };

  return (
    <ScreenScroll contentStyle={styles.inner}>
      <Text style={styles.hdr}>{tlName}</Text>
      <Text style={styles.sub}>
        Assign this team lead to a section (employees in that section roll up to
        this TL).
      </Text>
      {selection.ready && (
        <Text style={styles.currentLabel}>
          {selection.sectionId
            ? 'Current assignment is highlighted below.'
            : 'No section assigned (Clear is highlighted).'}
        </Text>
      )}
      {loading ? (
        <ActivityIndicator color={colors.accentWarn} style={{ marginTop: 24 }} />
      ) : (
        <View style={styles.list}>
          <Pressable
            style={[
              styles.row,
              selection.ready &&
                selection.sectionId === null &&
                styles.rowSelected,
            ]}
            onPress={() => pick(null)}>
            <Text style={styles.rowText}>Clear section</Text>
          </Pressable>
          {sections.map(s => {
            const sel =
              selection.ready && selection.sectionId != null && selection.sectionId === s.id;
            return (
              <Pressable
                key={s.id}
                style={[styles.row, sel && styles.rowSelected]}
                onPress={() => pick(s.id)}>
                <Text style={styles.rowText}>{s.name}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  inner: { padding: 16, paddingBottom: 40 },
  hdr: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  sub: { fontSize: 12, color: colors.textSecondary, marginBottom: 8, lineHeight: 18 },
  currentLabel: {
    fontSize: 11,
    color: colors.accentWarn,
    marginBottom: 16,
    lineHeight: 16,
  },
  list: { gap: 8 },
  row: {
    padding: 14,
    backgroundColor: colors.bgSurface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderCyan,
  },
  rowSelected: {
    borderColor: colors.accentWarn,
    borderWidth: 2,
    backgroundColor: colors.bgSurface3,
  },
  rowText: { fontSize: 14, color: colors.textPrimary },
});
