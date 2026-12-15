import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '@/components/Button';
import { Field } from '@/components/Field';
import { Display } from '@/components/Display';
import { Notice } from '@/components/Notice';
import { Band } from '@/components/Band';
import { Cell } from '@/components/Cell';
import { Rings } from '@/components/Rings';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { fullDay } from '@/features/calendar/schedule';
import { useAnswers, useRevealSeen, useSaveAnswer, useToday } from '@/features/daily/hooks';
import { LockRow, Note, RevealNote, SealedNote } from '@/features/daily/Notes';
import { ANSWER_MAX, answerProblem, kindWord, phaseOf } from '@/features/daily/state';
import { useSession } from '@/features/session/SessionProvider';
import { dbMessage } from '@/lib/errors';
import { useTheme } from '@/lib/theme';

export default function Daily() {
  const router = useRouter();
  const { c } = useTheme();
  const { space: mySpace, session, profile } = useSession();
  const meId = session?.user.id;
  const partner = mySpace?.partnerNickname || mySpace?.partnerName || 'Your partner';
  const today = useToday(mySpace?.id, true);
  const t = today.data ?? null;
  const phase = t ? phaseOf(t) : 'yours';
  const answers = useAnswers(t?.prompt_id, `${t?.i_answered}-${t?.partner_answered}`);
  const mine = answers.data?.find((a) => a.user_id === meId) ?? null;
  const theirs = answers.data?.find((a) => a.user_id !== meId) ?? null;
  const reveal = useRevealSeen(phase === 'both' ? t?.prompt_id : undefined);
  const save = useSaveAnswer();

  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (mine && !editing) setText(mine.body); }, [mine, editing]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  const send = async () => {
    if (!t || !mySpace || !meId) return;
    const problem = answerProblem(text);
    if (problem) return setError(problem);
    setError(null);
    try {
      await save.mutateAsync({ promptId: t.prompt_id, relationshipId: mySpace.id, userId: meId, body: text, existingId: mine?.id ?? null });
      setEditing(false);
      await today.refetch();
    } catch (e) {
      setError(dbMessage(e as never));
    }
  };

  const top = <Band title="Daily question" lead={t ? fullDay(t.prompt_on) : null} onBack={back} />;

  if (today.isPending) return <Screen band={top}>{null}</Screen>;
  if (today.isError || !t) {
    return (
      <Screen band={top} footer={<Button label="Try again" onPress={() => { void today.refetch(); }} />}>
        <Notice>Today&apos;s question could not load. Check your connection and try again.</Notice>
      </Screen>
    );
  }

    const writing = phase === 'yours' || editing;
  const footer = writing
    ? <Button label={mine ? 'Save my answer' : 'Send my answer'} arrow onPress={() => { void send(); }} busy={save.isPending} disabled={text.trim().length === 0} />
    : phase === 'waiting'
      ? <Button label="Reword my answer" kind="secondary" onPress={() => setEditing(true)} />
      : <Button label="Past questions" kind="secondary" onPress={() => router.push('/daily/history')} />;

  const partnerLine = phase === 'yours' && t.partner_answered
    ? `${partner}\u2019s answer opens once you have shared yours.`
    : phase === 'yours'
      ? `${partner} will not see this until you both have answered. After that, neither of you can change it.`
      : `You can reword this until ${partner} answers.`;

  return (
    <Screen band={top} footer={footer}>
      <View style={{ gap: 12 }}>
        <Cell fill={c.roseFill} ring={false} cut={36} radius={26} padding={20} label={`${kindWord(t.kind)}. ${t.body}`} style={{ minHeight: 150, justifyContent: 'center' }}>
          <Rings color="#17151C" opacity={0.12} />
          <Display size={26} accessibilityRole="text" style={{ color: c.roseOnFill, lineHeight: 29, maxWidth: 300 }}>{t.body}</Display>
        </Cell>

        {error ? <Notice>{error}</Notice> : null}

        {writing ? (
          <>
            <View style={{ marginTop: 6 }}>
              <Field label={t.kind === 'activity' ? 'What did you do, or what will you do?' : 'Your answer'} value={text} onChangeText={(v) => { setError(null); setText(v); }}
                multiline autoCapitalize="sentences" maxLength={ANSWER_MAX + 50} placeholder="Write it the way you would say it"
                style={{ minHeight: 104, textAlignVertical: 'top', paddingTop: 14, paddingBottom: 14 }} />
            </View>
            {text.length > ANSWER_MAX * 0.8 ? (
              <Text variant="caption" tone={text.length > ANSWER_MAX ? 'statusErrorText' : 'textTertiary'} style={{ textAlign: 'right' }}>{text.length} / {ANSWER_MAX}</Text>
            ) : null}
            <LockRow>{partnerLine}</LockRow>
          </>
        ) : (
          <>
            {mine ? <Note name={profile?.first_name ?? null} tone="rose" body={mine.body} at={mine.answered_at} you /> : null}
            {phase === 'waiting' ? <SealedNote name={partner} answered={false} breathing /> : null}
            {phase === 'both' && theirs && reveal.seen !== null ? <RevealNote name={partner} body={theirs.body} at={theirs.answered_at} play={reveal.seen === false} onDone={reveal.mark} /> : null}
            {phase === 'both' && !theirs && !answers.isPending ? <Notice kind="info">Both of you have answered, but the answers could not load. Pull back and open this again.</Notice> : null}
            {phase === 'both' && theirs ? <Text variant="small" tone="textSecondary" center>That is today&apos;s. The next question arrives tomorrow.</Text> : null}
            {phase === 'waiting' ? <Text variant="small" tone="textSecondary">We will tell you when {partner} has answered. This screen also checks on its own.</Text> : null}
          </>
        )}
      </View>
    </Screen>
  );
}
