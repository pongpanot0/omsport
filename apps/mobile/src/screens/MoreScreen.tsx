import { StyleSheet, Text } from 'react-native';
import { Card, Screen } from '../components/ui';
import {
  moreItems,
  webOnlyFeatures,
  type MoreDestination,
} from '../navigation/role-nav';
import { colors } from '../theme';

export function MoreScreen({
  onOpenItem,
}: {
  onOpenItem: (item: MoreDestination) => void;
}) {
  return (
    <Screen title="More">
      {moreItems.map((item) => (
        <Card key={item.item} onPress={() => onOpenItem(item.item)}>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.body}>{item.description}</Text>
        </Card>
      ))}

      <Text style={styles.section}>Web-only for now</Text>
      {webOnlyFeatures.map((feature) => (
        <Text key={feature} style={styles.deferred}>
          · {feature}
        </Text>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { color: colors.muted, fontSize: 13 },
  deferred: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  section: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
    marginTop: 16,
  },
  title: { color: colors.text, fontSize: 16, fontWeight: '800' },
});
