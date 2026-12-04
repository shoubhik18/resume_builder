import React from 'react';
import { StyleSheet, Text, View } from '@react-pdf/renderer';

export type PdfStyle = React.ComponentProps<typeof View>['style'];

const styles = StyleSheet.create({
  section: {
    marginBottom: 7,
  },
  headerShell: {
    width: '100%',
    marginBottom: 2,
    paddingBottom: 2,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  headerShellAccent: {
    width: '100%',
    marginBottom: 2,
    paddingBottom: 2,
    borderBottomWidth: 1.5,
  },
  headerShellSidebar: {
    width: '100%',
    marginBottom: 2,
    paddingBottom: 2,
    borderBottomWidth: 1,
  },
  headerText: {
    fontSize: 10,
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: '#0F172A',
  },
  headerTextSidebar: {
    fontSize: 9,
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  entryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    width: '100%',
  },
  entryTitleCol: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    paddingRight: 8,
    maxWidth: '78%',
  },
  entryDateCol: {
    width: 96,
    flexShrink: 0,
    flexGrow: 0,
  },
  entryDateText: {
    fontSize: 8.5,
    color: '#64748B',
    fontWeight: 600,
    textAlign: 'right',
  },
  bulletRow: {
    flexDirection: 'row',
    marginTop: 2,
    paddingLeft: 2,
  },
  bulletMark: {
    width: 10,
    fontSize: 9.5,
    color: '#334155',
  },
  bulletText: {
    flex: 1,
    fontSize: 9.5,
    lineHeight: 1.35,
    color: '#334155',
  },
});

/** Keep a small block atomic across page breaks. */
export function KeepTogether({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: PdfStyle;
}) {
  return (
    <View wrap={false} style={style}>
      {children}
    </View>
  );
}

export type HeaderVariant = 'classic' | 'accent' | 'sidebar' | 'sidebarDark' | 'band' | 'bar';

/** Visual only — no wrap/minPresenceAhead (parent owns pagination). */
export function SectionHeaderInner({
  title,
  color,
  variant = 'classic',
}: {
  title: string;
  color?: string;
  variant?: HeaderVariant;
}) {
  if (variant === 'sidebar') {
    return (
      <View style={[styles.headerShellSidebar, { borderBottomColor: color || '#FDA4AF' }]}>
        <Text style={[styles.headerTextSidebar, { color: color || '#E11D48' }]}>{title}</Text>
      </View>
    );
  }

  if (variant === 'sidebarDark') {
    return (
      <View style={[styles.headerShellSidebar, { borderBottomColor: color || '#38BDF8' }]}>
        <Text style={[styles.headerTextSidebar, { color: color || '#7DD3FC' }]}>{title}</Text>
      </View>
    );
  }

  if (variant === 'band') {
    return (
      <View
        style={{
          width: '100%',
          marginBottom: 4,
          marginTop: 1,
          paddingVertical: 4,
          paddingHorizontal: 6,
          borderWidth: 1,
          borderColor: color || '#0F172A',
          backgroundColor: '#F8FAFC',
        }}
      >
        <Text
          style={{
            fontSize: 9,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: 1,
            color: color || '#0F172A',
            textAlign: 'center',
          }}
        >
          {title}
        </Text>
      </View>
    );
  }

  if (variant === 'bar') {
    return (
      <View
        style={{
          width: '100%',
          flexDirection: 'row',
          alignItems: 'center',
          marginBottom: 5,
        }}
      >
        <View
          style={{
            width: 4,
            height: 12,
            backgroundColor: color || '#0284C7',
            borderRadius: 1,
            marginRight: 6,
          }}
        />
        <Text
          style={{
            fontSize: 10,
            fontWeight: 700,
            textTransform: 'uppercase',
            letterSpacing: 0.6,
            color: '#0F172A',
          }}
        >
          {title}
        </Text>
      </View>
    );
  }

  if (variant === 'accent') {
    return (
      <View style={[styles.headerShellAccent, { borderBottomColor: color || '#0284C7' }]}>
        <Text style={styles.headerText}>{title}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.headerShell, color ? { borderBottomColor: color } : null]}>
      <Text style={styles.headerText}>{title}</Text>
    </View>
  );
}

/**
 * Standalone section title (not paired with body content).
 */
export function SectionHeaderBlock({
  title,
  color,
  variant = 'classic',
  minPresenceAhead = 80,
}: {
  title: string;
  color?: string;
  variant?: HeaderVariant;
  minPresenceAhead?: number;
}) {
  return (
    <View wrap={false} minPresenceAhead={minPresenceAhead} style={{ width: '100%' }}>
      <SectionHeaderInner title={title} color={color} variant={variant} />
    </View>
  );
}

/** Section container: header + body. Header stays with at least one content child. */
export function SectionBlock({
  title,
  color,
  variant = 'classic',
  children,
  style,
  spacing,
}: {
  title: string;
  color?: string;
  variant?: HeaderVariant;
  children: React.ReactNode;
  style?: PdfStyle;
  spacing?: number;
}) {
  const childNodes = React.Children.toArray(children);
  const [firstChild, ...restChildren] = childNodes;
  const sectionOpen =
    firstChild != null ? (
      <View wrap={false} minPresenceAhead={120} style={{ width: '100%' }}>
        <SectionHeaderInner title={title} color={color} variant={variant} />
        {firstChild}
      </View>
    ) : (
      <SectionHeaderBlock title={title} color={color} variant={variant} />
    );

  return (
    <View style={[styles.section, spacing !== undefined ? { marginBottom: spacing } : null, style]} wrap>
      {sectionOpen}
      {restChildren}
    </View>
  );
}

/**
 * Title + date row that never overlaps: title wraps in a capped column,
 * date sits in a fixed-width right column.
 */
export function EntryRow({
  title,
  date,
  titleStyle,
  dateStyle,
}: {
  title: React.ReactNode;
  date?: string | null;
  titleStyle?: PdfStyle;
  dateStyle?: PdfStyle;
}) {
  return (
    <View style={styles.entryRow} wrap={false}>
      <View style={styles.entryTitleCol}>
        {typeof title === 'string' || typeof title === 'number' ? (
          <Text style={titleStyle}>{title}</Text>
        ) : (
          title
        )}
      </View>
      {date ? (
        <View style={styles.entryDateCol}>
          <Text style={[styles.entryDateText, dateStyle]}>{date}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Single bullet row (text may wrap within the page). */
export function BulletRow({ text, style }: { text: string; style?: PdfStyle }) {
  const clean = text.replace(/^[\s•\-\*\u2022\u25E6\u25AA\u2023\u2043\u2219]+\s*/, '').trim();
  return (
    <View style={styles.bulletRow} wrap>
      <Text style={[styles.bulletMark, style ? { fontSize: (style as any).fontSize } : null]}>•</Text>
      <Text style={[styles.bulletText, style]}>{clean}</Text>
    </View>
  );
}

export function Bullets({ items, style }: { items: string[]; style?: PdfStyle }) {
  return (
    <>
      {items.filter(Boolean).map((b, i) => (
        <BulletRow key={i} text={b} style={style} />
      ))}
    </>
  );
}

export { styles as alignmentStyles };