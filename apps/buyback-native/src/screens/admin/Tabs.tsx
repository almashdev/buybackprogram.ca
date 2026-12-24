import { useState } from 'react';
import { Text, View } from 'react-native';
import { Row, Screen, Pressy, H1, useTheme } from '../../ui';
import { space, type } from '../../theme';
import { Route, useNav } from '../../nav';

/** A tab that holds a few site paths and lets the person switch between them (Reports, People). */
export function Switcher({ items }: { items: Array<{ label: string; path: string }> }) {
  const { c } = useTheme();
  const [i, setI] = useState(0);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', gap: space.s, padding: space.s }}>
        {items.map((x, n) => (
          <Pressy key={x.path} role="tab" label={x.label} onPress={() => setI(n)}>
            <Text style={{ color: n === i ? c.ink : c.text2, fontSize: type.small, fontWeight: '700', paddingHorizontal: space.m }}>{x.label}</Text>
          </Pressy>
        ))}
      </View>
      <View style={{ flex: 1 }}><Route path={items[i]!.path} /></View>
    </View>
  );
}

/** The More tab: every other Admin page, one tap each. */
export function More() {
  const { open } = useNav();
  const pages: Array<[string, string, string]> = [['/admin/marketing', 'Marketing', 'Events, videos, photos, advertising and directories.'], ['/admin/seo', 'Search', 'Which pages search engines may index, redirects and guides.'], ['/admin/health', 'Site health', 'Checks, jobs, errors and bug reports.'],
    ['/admin/self-healing', 'Self-healing', 'What the site fixed by itself and what needs you.'], ['/admin/agents', 'Agents', 'The assistant of each staff role: what it did, on or off.'], ['/admin/lens', 'Lens', 'Where people click and get stuck on the public pages.'], ['/admin/reply-channels', 'Reply channels', 'Each way customers write to us, and any message waiting too long for a reply.'], ['/admin/market-prices', 'Market prices', 'Market median, offer and listing price for each iPhone, and pinned prices.'], ['/admin/api', 'API and connector', 'Keys, phone keys and connected assistants.'], ['/admin/guides', 'Guides and languages', 'Guide rewrites, screenshots, French openings and the CRM.'],
    ['/admin/academy', 'Academy setup', 'Lessons, quizzes, pass mark and progress.'], ['/admin/deck', 'Investor deck', 'The slides and the investor updates.'], ['/admin/investors', 'Investors', 'Documents and the people let into the investor portal.']];
  return (
    <Screen>
      <H1>More</H1>
      {pages.map(([to, title, detail]) => <Row key={to} title={title} detail={detail} onPress={() => open(to)} />)}
    </Screen>
  );
}
