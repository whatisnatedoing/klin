// All marketing copy lives here so tone can be reviewed in one place against docs/branding/design-system.md §10.
// Every factual claim is tracked in docs/branding/claims-register.md and must be true at launch.

export const hero = {
  headline: 'Love, in all the little things.',
  support:
    'A private space for two, to talk, keep your memories and plan things together.',
  secondary: { label: 'Explore Klin', href: '#little-world' },
};

export const sections = {
  world: {
    title: 'A small, private place for the two of you.',
    body: [
      'Klin is made for two people and no one else. There is no feed, no followers and nothing to perform. Just you, your person and whatever you decide to keep here.',
      'Only the two of you can open what is inside your space.',
    ],
  },
  chat: {
    title: 'Conversations that bring you closer.',
    body: 'Talk the way you already do: short messages, photos, voice notes and the occasional long one. Replies, reactions and read receipts are there when you want them. When typing is not enough, call.',
    facts: [
      ['Messages', 'Text, photos and video, with replies, reactions, edits and search.'],
      ['Voice notes', 'For when it is easier to say it out loud.'],
      ['Calls', 'Voice or video, one to one, from the same screen.'],
    ] as const,
  },
  memories: {
    title: 'Memories worth keeping.',
    body: 'Save a photo with a few words, the date and where you were. Sort them into albums, find them again by year or by place, and look back on a monthly recap when you feel like it.',
  },
  calendar: {
    title: 'A calendar for two.',
    body: 'Dates, birthdays, trips and the ordinary Tuesday you do not want to forget. Mark an event as yours alone or as shared, and ask for a yes or a maybe.',
    kinds: ['Date nights', 'Birthdays and anniversaries', 'Trips', 'Reminders for small things', 'Events only you can see'],
  },
  daily: {
    title: 'Little things, every day.',
    body: 'One question a day. You each answer on your own, and the answers appear together once you have both written yours. There are no scores. Skip a day and nothing happens.',
    questions: [
      { q: 'What is something small that made you smile this week?', theirs: 'That you remembered the name of my dentist’s receptionist.' },
      { q: 'Which ordinary day with me would you relive?', theirs: 'That slow Sunday when the power went out and we ate cereal by candlelight.' },
      { q: 'What did you need to hear this week that nobody said?', theirs: 'That I am allowed to rest without earning it first.' },
    ],
  },
  letters: {
    title: 'Letters and shared journals.',
    body: 'Write a letter now, or set it to arrive on your anniversary. Keep a private diary that is only yours, and a shared one for the things you want to remember together.',
    letter: {
      salutation: 'Sam,',
      paragraphs: [
        'You left a note in my coat pocket again. I found it at the bus stop and read it twice before I got on.',
        'I am not going to tell you what it did to my day, but I will be quietly smug until Friday.',
      ],
      closing: 'Yours,',
      from: 'A.',
      arrives: 'Arrives on 14 February',
    },
  },
  ideas: {
    title: 'Date ideas and bucket lists.',
    body: 'Stuck on what to do on Saturday? Browse ideas for at home, outdoors, on a budget or across a few time zones, and save the good ones to a list you share.',
    items: [
      { text: 'Cook something neither of you has tried', done: true },
      { text: 'A film night with one rule: no phones', done: false },
      { text: 'Walk somewhere you have never been', done: false },
      { text: 'Plan a visit, then count down the days', done: false },
      { text: 'Write down five places for one day', done: false },
    ],
  },
  assistant: {
    title: 'A little help finding the right words.',
    body: 'Sometimes you know what you feel but not how to say it. The assistant can suggest ways to start a conversation, draft an appreciation note or help you think through something difficult.',
    points: [
      'It only sees what you choose to show it.',
      'You can turn it off at any time.',
      'It is not a therapist and does not diagnose anything.',
    ],
    link: { label: 'How the assistant handles your data', href: '/privacy#assistant' },
  },
  how: {
    title: 'Three steps to get started.',
    steps: [
      { title: 'Create your Klin account', body: 'Your name, your birthday and a password, or sign in with Apple or Google. It takes a minute.' },
      { title: 'Invite your person', body: 'Send a code or a link. They look it over and join when they are ready.' },
      { title: 'Start building your shared world', body: 'Send a message, save a photo, plan a date. There is no right order.' },
    ],
  },
  story: {
    title: 'Because love lives in the little things.',
    body: [
      'Most relationships are not held together by anniversaries. They are held together by the text about the weather, the song sent at midnight, the photo of a bad sandwich you both still talk about.',
      'We made Klin because those things deserve somewhere to live that is not a crowded group chat or a camera roll nobody scrolls. It is a small space for two people. It will not ask you to perform and it will not keep score.',
      'It just keeps the little things close, so they are easy to find when you want them.',
    ],
  },
  preview: {
    title: 'A look inside.',
    captions: ['Home', 'Chat', 'Memories', 'Calendar', 'Today’s question', 'A letter'],
  },
  plus: {
    title: 'Free is enough to start.',
    body: 'Klin Plus is there if you want more room. Nothing is charged without your confirmation, and prices appear in the app before you pay, in your own currency.',
    rows: [
      ['Pairing and messages', 'Included', 'Included'],
      ['Memories', 'A basic vault', 'More storage and advanced recaps'],
      ['Calendar', 'Shared calendar', 'Advanced reminders'],
      ['Daily questions', 'One a day', 'One a day, plus premium activities'],
      ['Journaling', 'Basic journaling', 'Extended diary'],
      ['Assistant', 'A few messages a day', 'A higher daily limit'],
      ['Anniversaries', 'Milestones and countdowns', 'Anniversary experiences'],
      ['Look and feel', 'Light and dark', 'Custom themes'],
    ] as const,
  },
  download: {
    title: 'Your little world is waiting.',
    prelaunch: 'Klin is not out yet. We will open the doors soon.',
  },
};

export type Faq = { q: string; a: string };

export const faqs: Faq[] = [
  {
    q: 'What is Klin?',
    a: 'Klin is a private app for two people. Talk, share photos and videos, keep memories, plan dates, write letters and keep journals, all in one shared space.',
  },
  {
    q: 'Is Klin free?',
    a: 'Yes, to start. Free covers pairing, messaging, a basic memory vault, the shared calendar, daily questions and basic journaling. Klin Plus adds more room and some extras.',
  },
  {
    q: 'How do I invite my partner?',
    a: 'Create your space and Klin gives you a code and a link. Send either one. Your partner signs up or logs in, looks over the invitation and chooses to join. Each invitation works once and expires after seven days.',
  },
  {
    q: 'Can we use Klin long-distance?',
    a: 'Yes. Klin shows each of you the other’s local time, counts down to your next visit, suggests things to do apart and lets you leave notes and letters that arrive at the right moment.',
  },
  {
    q: 'Is our information private?',
    a: 'Only the two people in a space can open its messages, photos, memories and shared journals. Private diary entries and private mood notes are visible only to the person who wrote them. Your data is encrypted in transit and at rest. Klin is not end-to-end encrypted, which means our servers process your content to run the app, and we would rather tell you that plainly. Klin’s admin tools show account details, not your conversations. The Privacy page has the full detail.',
  },
  {
    q: 'Can I use Klin on Android and iPhone?',
    a: 'Yes. Klin is one app, built for both iPhone and Android.',
  },
  {
    q: 'Can I leave a relationship space?',
    a: 'Yes, whenever you like. Klin shows you exactly what happens first. Shared items become read-only for 30 days so you can export them, and your private diary and mood notes stay yours.',
  },
  {
    q: 'What is Klin Plus?',
    a: 'An optional subscription that gives you more storage, advanced recaps and reminders, custom themes, a higher daily limit for the assistant and anniversary experiences. If either of you subscribes, it covers both of you.',
  },
  {
    q: 'Can I delete my account?',
    a: 'Yes. Go to Profile, then Account, then Delete account. You confirm with your password, and there is a 14 day window to change your mind before your data is removed. Subscriptions are managed in the App Store or Google Play and are not cancelled automatically.',
  },
];

// The homepage shows the five questions people ask first. The Support page has all of them.
export const homeFaqs: Faq[] = [faqs[0], faqs[1], faqs[2], faqs[4], faqs[6]];

export const featureGroups = [
  {
    title: 'Talk',
    items: [
      ['Private chat', 'Messages, photos, video and voice notes, with replies, reactions, edits, read receipts and search.'],
      ['Calls', 'Voice and video calls between the two of you, with a call history.'],
      ['Little appreciations', 'Send a quick thank-you without opening the whole conversation.'],
    ],
  },
  {
    title: 'Keep',
    items: [
      ['Memory vault', 'Photos and videos with captions, dates and places, in albums, by year or by event.'],
      ['Recaps', 'A monthly look back, and a longer one on your anniversary.'],
      ['Timeline', 'Memories, milestones and finished plans in the order they happened.'],
      ['Our places', 'The restaurants, trips and corners that mean something to you.'],
    ],
  },
  {
    title: 'Plan',
    items: [
      ['Shared calendar', 'Dates, birthdays, trips and reminders. Shared or just yours.'],
      ['Milestones', 'Anniversaries, first dates and countdowns to the next time you see each other.'],
      ['Shared lists', 'Shopping, packing and anything else you keep in two heads.'],
      ['Bucket list', 'Things you want to do together, with target dates, photos and a place to attach the memory once you have done them.'],
    ],
  },
  {
    title: 'Write',
    items: [
      ['Love letters', 'Write now, schedule for later, or surprise them. Drafts and an archive included.'],
      ['Personal diary', 'Private by default. Text and photos.'],
      ['Shared diary', 'Entries you both can read, with room to reply.'],
      ['Little surprises', 'Notes and reminders that arrive when you choose.'],
    ],
  },
  {
    title: 'Reflect',
    items: [
      ['Daily question', 'Answer on your own, then see each other’s answers together.'],
      ['Mood check-ins', 'Share how you are feeling, or keep it to yourself. Notes stay private unless you share them.'],
      ['Streaks, if you want them', 'Off until you both say yes. You choose what counts, whether it takes both of you, and how many quiet days are fine.'],
      ['The assistant', 'Help with words, ideas and reflection. It only sees what you show it.'],
    ],
  },
  {
    title: 'Discover',
    items: [
      ['Date ideas', 'At home, outdoors, on a budget, long-distance, movie nights, cooking challenges and more.'],
      ['Shared music', 'Songs with dedications and links to the service you already use.'],
      ['Long-distance mode', 'Two clocks, shared countdowns and ideas for dates apart.'],
    ],
  },
] as const;
