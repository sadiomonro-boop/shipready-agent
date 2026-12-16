import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
} from '@forge/react';
import { invoke } from '@forge/bridge';

function appearanceFor(score) {
  if (score >= 80) return 'success';
  if (score >= 55) return 'inprogress';
  if (score >= 35) return 'moved';
  return 'removed';
}

const App = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [posting, setPosting] = useState(false);
  const [posted, setPosted] = useState(false);

  const load = useCallback(() => {
    setError(null);
    invoke('getReadiness')
      .then(setData)
      .catch((e) => setError(e?.message || 'Could not load the readiness score.'));
  }, []);

  useEffect(load, [load]);

  const postChecklist = async () => {
    setPosting(true);
    try {
      await invoke('postChecklist');
      setPosted(true);
    } catch (e) {
      setError(e?.message || 'Could not post the checklist comment.');
    } finally {
      setPosting(false);
    }
  };

  if (error) {
    return (
      <Stack space="space.100">
        <SectionMessage appearance="error" title="ShipReady could not score this issue">
          <Text>{error}</Text>
        </SectionMessage>
        <Button onClick={load}>Try again</Button>
      </Stack>
    );
  }
  if (!data) {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" />
        <Text>Scoring readiness…</Text>
      </Inline>
    );
  }

  return (
    <Stack space="space.150">
      <Inline space="space.100" alignBlock="center">
        <Heading size="large">{data.score}/100</Heading>
        <Lozenge appearance={appearanceFor(data.score)}>{data.verdict}</Lozenge>
      </Inline>
      <Stack space="space.050">
        {data.checks.map((check) => (
          <Inline key={check.label} space="space.100" alignBlock="center">
            <Lozenge appearance={check.ok ? 'success' : 'removed'}>
              {check.points}/{check.max}
            </Lozenge>
            <Text>{check.label}</Text>
          </Inline>
        ))}
      </Stack>
      {data.gaps.length > 0 ? (
        <Stack space="space.050">
          <Heading size="small">Fix before starting</Heading>
          {data.gaps.map((gap) => (
            <Text key={gap.label}>
              • {gap.label}: {gap.detail}
            </Text>
          ))}
        </Stack>
      ) : (
        <Text>No gaps found. This issue is ready to start.</Text>
      )}
      <Inline space="space.100">
        <Button appearance="primary" onClick={postChecklist} isDisabled={posting || posted}>
          {posted ? 'Checklist posted' : posting ? 'Posting…' : 'Post checklist as comment'}
        </Button>
        <Button onClick={load}>Refresh</Button>
      </Inline>
      <Text>Ask ShipReady in Rovo Chat for project-wide blockers and risk.</Text>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
