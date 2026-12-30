import React, { useMemo } from 'react';
import { Linking, StyleProp, Text, TextStyle } from 'react-native';
import { linkifyText } from '../utils/linkify';

export interface LinkedTextProps {
  text: string;
  linkColor: string;
  numberOfLines?: number;
  style?: StyleProp<TextStyle>;
  testID?: string;
}

/**
 * Texto con las URL detectadas como enlaces pulsables dentro del propio
 * párrafo, conservando saltos de línea y el resto del texto sin cambios.
 */
export function LinkedText({
  text,
  linkColor,
  numberOfLines,
  style,
  testID,
}: LinkedTextProps) {
  const segments = useMemo(() => linkifyText(text), [text]);

  return (
    <Text testID={testID} numberOfLines={numberOfLines} style={style}>
      {segments.map((segment, index) =>
        segment.type === 'link' ? (
          <Text
            key={`${index}-${segment.href}`}
            testID="description-link"
            accessibilityRole="link"
            accessibilityLabel={`Abrir enlace ${segment.text}`}
            onPress={() => {
              Linking.openURL(segment.href).catch(() => {});
            }}
            style={{ color: linkColor, textDecorationLine: 'underline' }}
          >
            {segment.text}
          </Text>
        ) : (
          <Text key={`${index}-text`}>{segment.text}</Text>
        )
      )}
    </Text>
  );
}
