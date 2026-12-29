/**
 * Real runs of Pratik's pipelines, replayed in the "One command" section.
 * Nothing here is estimated: times and results are copied from the files below.
 *
 *  - Fun Facts AI: the log of `autopilot.py run`, 27 Dec 2026, 23:25:53 to
 *    23:43:38 (funfacts/shorts-gen). Log lines are the program's own, some cut short.
 *  - AI/ML Explainer: the time_taken record saved with "How Your Phone Hears Its
 *    Wake Word", 17 Dec 2026 (AI:ML-Explainer/output/how-your-phone-hears-you).
 *  - Ask YatraOne: what its rule parser returned for these sentences on
 *    28 Dec 2026. No model was running.
 */

export type StepKind = 'work' | 'refused' | 'passed'

export interface RunStep {
  /** Seconds from the start of the run. */
  from: number
  to: number
  kind: StepKind
  name: string
  /** What came out of it. */
  result: string
}

export interface RunLine {
  at: number
  text: string
  tone?: 'bad' | 'good'
}

export interface Run {
  id: string
  projectId: string
  tab: string
  promise: string
  command: string
  date: string
  /** Clock time at the start, in seconds after midnight. */
  startClock: number
  total: number
  /** How much faster than real life the replay runs. */
  speed: number
  headline: string
  story: string
  steps: RunStep[]
  log: RunLine[]
  /** What the output frame says before the video exists, by time. */
  waiting: { until: number; text: string }[]
  output: {
    title: string
    detail: string
    frame: { src: string; alt: string; portrait: boolean }
    extras: { src: string; alt: string }[]
    link: { url: string; label: string }
  }
}

export const RUNS: Run[] = [
  {
    id: 'fun-facts-ai',
    projectId: 'fun-facts-ai',
    tab: 'Fun Facts AI',
    promise: 'No topic given. A Short on YouTube.',
    command: 'python3 autopilot.py run',
    date: '27 December 2026',
    startClock: 23 * 3600 + 25 * 60 + 53,
    total: 1065,
    speed: 45,
    headline: 'It turned down five of its own stories, then uploaded the sixth.',
    story:
      'A local model writes each script. Code checks length, names, years and numbers, and a second pass checks every sentence against the Wikipedia article. A script gets four tries, then the topic is dropped.',
    steps: [
      { from: 0, to: 146, kind: 'work', name: 'Find a topic', result: '211 articles scanned, 6 tried in this run' },
      { from: 146, to: 257, kind: 'refused', name: 'Emu War', result: 'Two sentences the article does not support' },
      { from: 257, to: 357, kind: 'refused', name: 'Wojtek', result: 'Too many callouts, a number in digits' },
      { from: 357, to: 435, kind: 'refused', name: 'Dancing plague of 1518', result: '27 sentences, the limit is 18' },
      { from: 435, to: 529, kind: 'refused', name: 'Mary Celeste', result: '16 callouts, the limit is 10' },
      { from: 529, to: 646, kind: 'refused', name: 'Year Without a Summer', result: 'Too short, and 19 callouts' },
      { from: 646, to: 747, kind: 'passed', name: 'Tulip mania', result: '12 of 12 sentences supported' },
      { from: 747, to: 838, kind: 'work', name: 'Plan the scenes', result: '10 scenes and a cast' },
      { from: 838, to: 884, kind: 'work', name: 'Voice and word timings', result: '46 seconds of narration' },
      { from: 884, to: 926, kind: 'work', name: 'Animate, score and title', result: '1,380 frames, music and effects' },
      { from: 926, to: 1038, kind: 'work', name: 'Final video', result: '1080 × 1920, captions included' },
      { from: 1038, to: 1065, kind: 'work', name: 'Upload to YouTube', result: 'Title, tags, thumbnail, saved' },
    ],
    log: [
      { at: 0, text: 'preflight | writer model qwen3:8b ok' },
      { at: 0, text: 'preflight | signed in to YouTube Studio' },
      { at: 20, text: 'trends | 211 distinct articles from the live sources' },
      { at: 21, text: 'trends | server asked us to slow down (HTTP 429); waiting 46s' },
      { at: 146, text: 'writer | topic 1: Emu War' },
      { at: 190, text: 'writer | facts: the model picked 12, 12 are really in the article' },
      { at: 257, text: 'writer | fact check: 13/15 sentences supported by the article' },
      { at: 257, text: 'writer | rejected: "The farmers had no help from the government."', tone: 'bad' },
      { at: 257, text: "writer | no acceptable script for 'Emu War' after 4 attempts", tone: 'bad' },
      { at: 257, text: 'writer | topic 2: Wojtek' },
      { at: 341, text: 'writer | rejected: the year 1945 is not in the SOURCE; remove it', tone: 'bad' },
      { at: 357, text: "writer | no acceptable script for 'Wojtek' after 4 attempts", tone: 'bad' },
      { at: 357, text: 'writer | topic 3: Dancing plague of 1518' },
      { at: 435, text: 'writer | rejected: it has 27 sentences; it must have 10 to 18', tone: 'bad' },
      { at: 435, text: "writer | no acceptable script for 'Dancing plague of 1518'", tone: 'bad' },
      { at: 435, text: 'writer | topic 4: Mary Celeste' },
      { at: 529, text: 'writer | rejected: use simpler words instead of: disappearances', tone: 'bad' },
      { at: 529, text: "writer | no acceptable script for 'Mary Celeste'", tone: 'bad' },
      { at: 529, text: 'writer | topic 5: Year Without a Summer' },
      { at: 603, text: 'writer | rejected: the year 1300 is not in the SOURCE; remove it', tone: 'bad' },
      { at: 646, text: "writer | no acceptable script for 'Year Without a Summer'", tone: 'bad' },
      { at: 646, text: 'writer | topic 6: Tulip mania' },
      { at: 701, text: 'writer | rejected: it has 23 sentences; it must have 10 to 18', tone: 'bad' },
      { at: 719, text: 'writer | rejected: it has 14 callout tags; it needs at most 10', tone: 'bad' },
      { at: 746, text: 'writer | fact check: 12/12 sentences supported by the article', tone: 'good' },
      { at: 746, text: 'writer | script accepted', tone: 'good' },
      { at: 838, text: 'render | script ok 1m 30s 10 scenes' },
      { at: 884, text: 'render | voice ok 0m 46s 46.0s of narration' },
      { at: 920, text: 'render | visuals ok 0m 36s 10 scene clips, 1380 frames' },
      { at: 926, text: 'render | publish ok "Tulips That Cost More Than a House"' },
      { at: 1037, text: 'render | compose ok 1m 51s 46.0s, 1080x1920' },
      { at: 1042, text: 'studio | Studio is open on the right channel' },
      { at: 1063, text: 'upload | DONE in 25s', tone: 'good' },
      { at: 1065, text: 'done | UPLOADED (private) total time 17m45s', tone: 'good' },
    ],
    waiting: [
      { until: 146, text: 'Looking for a story' },
      { until: 746, text: 'No script has passed yet' },
      { until: 1038, text: 'Script passed. Making the video' },
      { until: 1065, text: 'Uploading' },
    ],
    output: {
      title: 'Tulips That Cost More Than a House',
      detail: 'The run saved it as private. It is public now.',
      frame: { src: '/projects/fun-facts-ai/tulips.jpg', alt: 'A frame of the finished Short: a cartoon man in blue beside a fence, with 1634 on a yellow sign and the caption Netherlands', portrait: true },
      extras: [],
      link: { url: 'https://youtube.com/shorts/5AiQ8OjDdcI', label: 'Watch the Short' },
    },
  },
  {
    id: 'explained-visually',
    projectId: 'explained-visually',
    tab: 'AI/ML Explainer',
    promise: 'One script in. Five videos out.',
    command: 'python3 ai_explainer.py',
    date: '17 December 2026',
    startClock: 20 * 3600 + 28 * 60 + 55,
    total: 1976,
    speed: 120,
    headline: 'One written script became a 70-second explainer and four Shorts.',
    story:
      'The script drives everything: the voice, the word timings and the Blender scene. The same scene is rendered twice, wide and vertical, and the vertical one is cut into Shorts.',
    steps: [
      { from: 0, to: 73, kind: 'work', name: 'Voice and word timings', result: 'Kokoro reads the script' },
      { from: 73, to: 1086, kind: 'work', name: 'Wide video', result: '1920 × 1080, 70 seconds, in Blender' },
      { from: 1086, to: 1958, kind: 'work', name: 'Vertical video', result: 'The same scene laid out for phones' },
      { from: 1958, to: 1976, kind: 'passed', name: 'Cut the Shorts', result: 'Four Shorts of 17 seconds, titled' },
    ],
    log: [],
    waiting: [
      { until: 73, text: 'Recording the voice' },
      { until: 1086, text: 'Rendering the wide video' },
      { until: 1958, text: 'Rendering the vertical video' },
      { until: 1976, text: 'Cutting the Shorts' },
    ],
    output: {
      title: 'How Your Phone Hears Its Wake Word',
      detail: 'Title, description and hashtags are written to a file beside the videos.',
      frame: { src: '/projects/explained-visually/wake-word.jpg', alt: 'A frame of the wide video: Step 2, a tiny guard chip, with a drawing of a small neural network', portrait: false },
      extras: [1, 2, 3, 4].map((n) => ({
        src: `/projects/explained-visually/short-${n}.jpg`,
        alt: `Short ${n}: ${['one phrase only', 'a tiny guard chip', 'sound as a picture', 'wake the big brain'][n - 1]}`,
      })),
      link: { url: 'https://www.youtube.com/@AIMLExplainer/videos', label: 'See the channel' },
    },
  },
]

/** One part of a sentence, and the filters the search read from it. */
export interface AskPart {
  words: string
  filters: string[]
}

export const ASKS: { id: string; parts: AskPart[] }[] = [
  {
    id: 'class',
    parts: [
      { words: 'cooking class', filters: ['Experiences', 'Cooking'] },
      { words: 'in Kathmandu', filters: ['in Kathmandu'] },
      { words: 'under 2000', filters: ['up to Rs 2,000'] },
      { words: 'on Saturday', filters: ['on Saturday'] },
      { words: 'for 2 people', filters: ['for 2 people'] },
    ],
  },
  {
    id: 'scooter',
    parts: [
      { words: 'automatic', filters: ['Automatic'] },
      { words: 'scooter', filters: ['Vehicles to rent', 'Scooter'] },
      { words: 'in Lakeside', filters: ['in Pokhara'] },
      { words: 'under Rs 1500', filters: ['up to Rs 1,500'] },
    ],
  },
  {
    id: 'guide',
    parts: [
      { words: 'trekking guide', filters: ['Guides and porters', 'Trekking guide'] },
      { words: 'in Pokhara', filters: ['in Pokhara'] },
      { words: 'who speaks German', filters: ['speaks German'] },
      { words: 'under $40', filters: ['up to $40'] },
    ],
  },
]
