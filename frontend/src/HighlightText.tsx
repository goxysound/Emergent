import React from 'react';
import { Text, TextStyle, StyleProp } from 'react-native';
import { COLORS } from './theme';

type Props = {
  text: string;
  query: string;
  style?: StyleProp<TextStyle>;
  highlightStyle?: StyleProp<TextStyle>;
  numberOfLines?: number;
};

export default function HighlightText({ text, query, style, highlightStyle, numberOfLines }: Props) {
  const q = (query || '').trim();
  if (!q) {
    return <Text style={style} numberOfLines={numberOfLines}>{text}</Text>;
  }
  const lower = text.toLowerCase();
  const ql = q.toLowerCase();
  const idx = lower.indexOf(ql);
  if (idx === -1) {
    return <Text style={style} numberOfLines={numberOfLines}>{text}</Text>;
  }
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + q.length);
  const after = text.slice(idx + q.length);
  const hl = highlightStyle ?? { backgroundColor: '#FEF3C7', color: COLORS.textPrimary, fontWeight: '800' };
  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {before}
      <Text style={hl}>{match}</Text>
      {after}
    </Text>
  );
}
