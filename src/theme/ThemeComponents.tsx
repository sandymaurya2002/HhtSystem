/**
 * Example primitives using centralized theme tokens.
 * Prefer these patterns in new screens; existing screens already use `colors` / `theme`.
 */
import React, { useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
} from 'react-native';
import { colors } from './colors';
import { theme } from './theme';

type ButtonVariant = 'primary' | 'secondary';

export function ThemedButton({
  title,
  onPress,
  variant = 'primary',
  disabled,
}: {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
}) {
  const isPrimary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        isPrimary ? styles.btnPrimary : styles.btnSecondary,
        pressed && styles.btnPressed,
        disabled && styles.btnDisabled,
      ]}>
      <Text
        style={[
          styles.btnText,
          isPrimary ? styles.btnTextPrimary : styles.btnTextSecondary,
        ]}>
        {title}
      </Text>
    </Pressable>
  );
}

export function ThemedTextInput({
  label,
  ...props
}: TextInputProps & { label?: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={theme.input.placeholder}
        {...props}
        onBlur={e => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        onFocus={e => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        style={[
          styles.input,
          { borderColor: focused ? theme.input.borderFocused : theme.input.border },
          props.style,
        ]}
      />
    </View>
  );
}

/** Simple in-screen header (when not using React Navigation header). */
export function ThemedScreenHeader({
  title,
  right,
}: {
  title: string;
  right?: ReactNode;
}) {
  return (
    <View style={styles.header}>
      <Text style={styles.headerTitle}>{title}</Text>
      {right ? <View>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  btn: {
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimary: {
    backgroundColor: theme.button.primaryBg,
  },
  btnSecondary: {
    backgroundColor: theme.button.secondaryBg,
    borderWidth: 1,
    borderColor: colors.borderCyan,
  },
  btnPressed: { opacity: 0.88 },
  btnDisabled: { opacity: 0.5 },
  btnText: { fontSize: 15, fontWeight: '700' },
  btnTextPrimary: { color: theme.button.primaryText },
  btnTextSecondary: { color: theme.button.secondaryText },

  field: { gap: 6 },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  input: {
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.textPrimary,
    backgroundColor: theme.input.background,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: theme.navigation.headerBackground,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderCyan,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
  },
});
