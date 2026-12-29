/**
 * "Ask me" for the 3D portrait page. Matches a visitor's question to a part of
 * the portfolio and answers only from profile.ts, so nothing is made up.
 */
import { portfolio } from '../content/profile'
import type { Project, SkillTech, SkillZone } from '../content/types'

export type SectionId = 'about' | 'experience' | 'skills' | 'projects' | 'achievements' | 'contact'

export type Action =
  | { kind: 'section'; id: SectionId }
  | { kind: 'project'; id: string }
  | { kind: 'game' }
  | { kind: 'ride' }
  | { kind: 'link'; href: string; label: string }

export interface Answer {
  text: string
  /** Where "take me there" goes. */
  action?: Action
  /** On-page list that "stay here" opens instead. */
  panel?: SectionId
}

const { identity, about, experience, skills, projects, milestones, contact, channels } = portfolio
const firstName = identity.name.split(' ')[0]

export const SECTION_LABEL: Record<SectionId, string> = {
  about: 'About me',
  experience: 'Experience',
  skills: 'Skills',
  projects: 'Projects',
  achievements: 'Achievements',
  contact: 'Contact',
}

const list = (items: string[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`

const firstSentence = (s: string) => {
  const m = s.match(/^.*?[.!?](\s|$)/)
  return (m ? m[0] : s).trim()
}

export function actionHref(a: Action): string {
  switch (a.kind) {
    case 'section':
      return `/#${a.id}`
    case 'project':
      return `/#project/${a.id}`
    case 'game':
      return '/?play'
    case 'ride':
      return '/ride/'
    case 'link':
      return a.href
  }
}

export function actionLabel(a: Action): string {
  switch (a.kind) {
    case 'section':
      return SECTION_LABEL[a.id]
    case 'project':
      return projects.find((p) => p.id === a.id)?.name ?? 'the project'
    case 'game':
      return 'Web Explorer'
    case 'ride':
      return 'the city ride'
    case 'link':
      return a.label
  }
}

const norm = (s: string) =>
  ` ${s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .replace(/[.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `

/** True when the phrase appears as whole words. */
const has = (text: string, phrase: string) => text.includes(` ${norm(phrase).trim()} `)
const hasAny = (text: string, phrases: string[]) => phrases.some((p) => has(text, p))

// ---------------------------------------------------------------- channels
const CHANNEL_ALIASES: Record<string, string[]> = {
  'aiml-explainer': ['aiml explainer', 'aiml', 'ai ml explainer'],
  chaosreel: ['chaosreel', 'chaos reel'],
  'fun-facts-ai': ['fun facts ai', 'fun facts', 'funfacts', 'fun fact'],
}

function channelAnswer(text: string): Answer | undefined {
  const named = channels.find((c) => hasAny(text, CHANNEL_ALIASES[c.id] ?? [c.name]))
  if (named) return { text: `${named.name} (${named.handle}): ${named.about}`, action: { kind: 'link', href: named.url, label: named.name } }
  if (channels.length && hasAny(text, ['youtube', 'channel', 'channels', 'subscribe', 'videos', 'vlog']))
    return {
      text: `I run ${channels.length} YouTube channels: ${list(channels.map((c) => `${c.name} (${c.tagline})`))}.`,
      action: { kind: 'section', id: 'about' },
      panel: 'about',
    }
  return undefined
}

// ---------------------------------------------------------------- projects
const PROJECT_ALIASES: Record<string, string[]> = {
  'satisfying-ai': ['clipper', 'satisfying', 'shorts', 'clipping'],
  'new-vision': ['new vision', 'darpan', 'online store', 'store', 'shop', 'phone shop', 'ecommerce', 'e commerce', 'butwal'],
  'ai-motion-studio': ['motion studio', 'cartoon', 'cartoons', 'animation'],
  'explained-visually': ['explained visually', 'explainer', 'explainers', 'blender'],
  yatraone: ['yatraone', 'yatra one', 'yatra', 'yatralink', 'tourism', 'marketplace', 'guides', 'trekking'],
  'sentiment-app': ['sentiment app', 'sentiment analysis app', 'bert'],
  'spacex-landing': ['spacex', 'space x', 'falcon', 'falcon 9', 'landing', 'rocket'],
}

function matchProject(text: string): Project | undefined {
  let best: Project | undefined
  let bestScore = 0
  for (const p of projects) {
    const aliases = [p.name, p.id.replace(/-/g, ' '), ...(PROJECT_ALIASES[p.id] ?? [])]
    const score = aliases.reduce((s, a) => (has(text, a) ? s + a.length : s), 0)
    if (score > bestScore) {
      best = p
      bestScore = score
    }
  }
  return best
}

function projectAnswer(p: Project): Answer {
  const where = p.liveUrl ? ' It is live, and you can open it from the project page.' : ''
  return {
    text: `${p.name}: ${p.tagline}. ${firstSentence(p.description)}${where}`,
    action: { kind: 'project', id: p.id },
    panel: 'projects',
  }
}

// ------------------------------------------------------------------ skills
interface SkillHit {
  tech: SkillTech
  zone: SkillZone
}

const SKIP_TERMS = new Set(['ai', 'and', 'the', 'data', 'code', 'tools', 'models', 'web'])

const skillTerms: { term: string; hit: SkillHit }[] = skills.flatMap((zone) =>
  zone.technologies.flatMap((tech) => {
    const parts = tech.name
      .split(/[&(),/]| and /i)
      .map((s) => s.trim())
      .filter(Boolean)
    const terms = new Set<string>([tech.name, ...parts])
    // "Local LLMs" also answers "llm"; "Vector databases" answers "vector database".
    const plurals = Array.from(terms).filter((t) => /s$/i.test(t) && t.length > 4)
    for (const t of plurals) terms.add(t.slice(0, -1))
    return [...terms]
      .filter((t) => t.length >= 2 && !SKIP_TERMS.has(t.toLowerCase()))
      .map((term) => ({ term, hit: { tech, zone } }))
  }),
)
// Longest terms first, so "Speech-to-text (Whisper)" beats "Whisper" only when both appear.
skillTerms.sort((a, b) => b.term.length - a.term.length)

const EXTRA_SKILL_ALIASES: Record<string, string> = {
  llm: 'GPT-5.6 & Gemini',
  llms: 'GPT-5.6 & Gemini',
  gpt: 'GPT-5.6 & Gemini',
  'gpt-5': 'GPT-5.6 & Gemini',
  'gpt 5': 'GPT-5.6 & Gemini',
  gpt5: 'GPT-5.6 & Gemini',
  'gpt-4': 'GPT-5.6 & Gemini',
  openai: 'GPT-5.6 & Gemini',
  'large language models': 'GPT-5.6 & Gemini',
  'large language model': 'GPT-5.6 & Gemini',
  agents: 'AI agents & agentic workflows',
  agent: 'AI agents & agentic workflows',
  agentic: 'AI agents & agentic workflows',
  'code graph': 'AI agents & agentic workflows',
  'code graphs': 'AI agents & agentic workflows',
  codegraph: 'AI agents & agentic workflows',
  prompting: 'Prompt engineering',
  prompts: 'Prompt engineering',
  prompt: 'Prompt engineering',
  'computer vision': 'YOLO layout detection',
  'machine learning': 'Scikit-learn',
  ml: 'Scikit-learn',
  'retrieval augmented generation': 'RAG',
  embeddings: 'Vector databases',
  typescript: 'React & TypeScript',
  javascript: 'React & TypeScript',
  // Tools named inside a longer skill name, or in its evidence, so "Do you know YOLO?" gets a yes.
  yolo: 'YOLO layout detection',
  'next.js': 'React & TypeScript',
  nextjs: 'React & TypeScript',
  firestore: 'Firebase',
  postgresql: 'SQL',
  postgres: 'SQL',
  sqlite: 'SQL',
  pytest: 'Testing & CI',
  unittest: 'Testing & CI',
  'github actions': 'Testing & CI',
  nlp: 'Sentiment analysis',
  beautifulsoup: 'Web scraping',
  'beautiful soup': 'Web scraping',
  pyscenedetect: 'OpenCV',
  'scene detection': 'OpenCV',
  qwen: 'Local LLMs (Ollama)',
  kokoro: 'Text-to-speech',
  tts: 'Text-to-speech',
  vlm: 'Vision-language models',
  vlms: 'Vision-language models',
  stt: 'Speech-to-text (Whisper)',
  container: 'Docker',
  containers: 'Docker',
}

function matchSkill(text: string): SkillHit | undefined {
  for (const { term, hit } of skillTerms) if (has(text, term)) return hit
  for (const [alias, techName] of Object.entries(EXTRA_SKILL_ALIASES)) {
    if (!techName || !has(text, alias)) continue
    for (const zone of skills) {
      const tech = zone.technologies.find((t) => t.name === techName)
      if (tech) return { tech, zone }
    }
  }
  return undefined
}

// ---------------------------------------------------------------- sections
const KEYWORDS: { id: SectionId; words: string[] }[] = [
  { id: 'contact', words: ['contact', 'email', 'mail', 'phone', 'call', 'number', 'reach', 'hire', 'hiring', 'message', 'talk', 'connect', 'linkedin', 'available', 'freelance', 'job offer'] },
  { id: 'projects', words: ['projects', 'project', 'built', 'build', 'portfolio', 'apps', 'app', 'products', 'made', 'work samples', 'side projects', 'repos'] },
  { id: 'skills', words: ['skills', 'skill', 'stack', 'tech', 'technologies', 'technology', 'tools', 'languages', 'expertise', 'good at', 'know', 'use', 'used', 'ai', 'frameworks', 'toolbox'] },
  { id: 'experience', words: ['experience', 'work', 'working', 'job', 'career', 'misumi', 'company', 'employer', 'role', 'position', 'timeline', 'currently', 'do you do'] },
  { id: 'achievements', words: ['achievements', 'achievement', 'awards', 'certificates', 'certificate', 'certifications', 'certified', 'coursera', 'ibm', 'milestones', 'proud'] },
  { id: 'about', words: ['about', 'who are you', 'yourself', 'bio', 'background', 'education', 'study', 'studied', 'college', 'university', 'degree', 'studying', 'from', 'nepal', 'kathmandu', 'hobbies', 'hobby', 'interests', 'free time', 'riding', 'travel'] },
]

function sectionAnswer(id: SectionId): Answer {
  const current = experience.find((e) => e.current && e.kind === 'employment')
  switch (id) {
    case 'about':
      return { text: `${about.paragraphs[0]} Away from work I enjoy ${list(about.personalInterests.slice(0, 3).map((s) => s.toLowerCase()))}.`, action: { kind: 'section', id }, panel: id }
    case 'experience': {
      const builds = experience.filter((e) => e.kind === 'project').map((e) => e.organization)
      const now = current ? `Right now I'm a ${current.title} at ${current.organization}${current.start ? `, since ${current.start}` : ''}.` : ''
      return { text: `${now} Alongside it I have built ${list(builds)}.`.trim(), action: { kind: 'section', id }, panel: id }
    }
    case 'skills':
      return { text: `My skills cover ${skills.length} areas: ${list(skills.map((z) => z.name))}. Ask me about one tool, like RAG, YOLO or FastAPI.`, action: { kind: 'section', id }, panel: id }
    case 'projects':
      return { text: `I've built ${projects.length} projects, including ${list(projects.slice(0, 3).map((p) => p.name))}. Ask me about any of them.`, action: { kind: 'section', id }, panel: id }
    case 'achievements':
      return { text: `${milestones.length} milestones so far, including "${milestones[0].title}" and "${milestones[1].title}".`, action: { kind: 'section', id }, panel: id }
    case 'contact': {
      const phone = contact.links.find((l) => l.kind === 'phone')
      const email = contact.email ? `Email me at ${contact.email}` : 'Message me'
      return { text: `${email}${phone ? `, call ${phone.label}` : ''}, or connect on LinkedIn.`, action: { kind: 'section', id }, panel: id }
    }
  }
}

// ------------------------------------------------------------------ public
export const GREETING = `Hi, I'm ${firstName}. ${identity.current.title} at ${identity.current.organization}. Move around and I'll follow you. Ask me anything about my work.`

/** Lines for clicks on the portrait, built from the profile. */
export const CLICK_LINES: string[] = [
  `I'm a ${identity.current.title} at ${identity.current.organization}${identity.location ? `, based in ${identity.location}` : ''}.`,
  firstSentence(identity.intro),
  `I've built ${projects.length} projects. Ask me about ${projects[1]?.name ?? projects[0].name}.`,
  `My toolbox spans ${skills.length} areas, from ${skills[0].name} to ${skills[skills.length - 1].name}.`,
  'Want to swing through my city? Try the game.',
  'Or ride through the city with me on the bike.',
]

export const SUGGESTIONS = ['Your projects', 'What do you do?', 'Do you know RAG?', 'Contact', 'Play the game', 'Ride the city']

export function answer(raw: string): Answer {
  const text = norm(raw)
  if (!text.trim()) return { text: `Ask me about my projects, skills or experience, or how to contact me.` }

  if (/^ (hi|hello|hey|namaste|hola|yo|sup|good (morning|afternoon|evening))\b/.test(text) && text.trim().split(' ').length <= 4)
    return { text: `Namaste! ${GREETING.split('. ').slice(1).join('. ')}` }
  if (hasAny(text, ['thanks', 'thank you', 'thx', 'cheers'])) return { text: 'Anytime. Anything else you want to see?' }

  if (hasAny(text, ['ride', 'bike', 'motorbike', 'motorcycle', 'safari', 'drive', 'driving']))
    return { text: "Let's ride. The bike is waiting at the edge of my city, with every project on the way.", action: { kind: 'ride' } }
  if (hasAny(text, ['play', 'game', 'web explorer', 'swing', 'swinging']))
    return { text: 'Web Explorer: swing through my city and collect skills on the rooftops.', action: { kind: 'game' } }
  if (hasAny(text, ['cv', 'resume', 'résumé', 'curriculum']) && contact.cvUrl)
    return { text: 'Here is my CV, one page, as a PDF.', action: { kind: 'link', href: contact.cvUrl, label: 'my CV' } }
  if (hasAny(text, ['github', 'source code', 'repositories', 'repository'])) {
    const gh = contact.links.find((l) => l.kind === 'github')
    if (gh) return { text: 'My code lives on GitHub. Each project page links the repo when it is public.', action: { kind: 'link', href: gh.url, label: 'GitHub' } }
  }

  const channel = channelAnswer(text)
  if (channel) return channel

  const project = matchProject(text)
  if (project) return projectAnswer(project)

  const skill = matchSkill(text)
  if (skill) return { text: `Yes. ${skill.tech.name}: ${skill.tech.evidence}`, action: { kind: 'section', id: 'skills' }, panel: 'skills' }

  if (identity.location && !hasAny(text, ['work', 'working', 'job', 'study', 'studying']) && hasAny(text, ['where do you live', 'where are you', 'where you live', 'your location', 'location', 'based', 'located', 'live in']))
    return { text: `I'm based in ${identity.location}.`, action: { kind: 'section', id: 'about' }, panel: 'about' }

  // "Do you know X?" for a tool that is not in the profile: say so plainly. "What do you use?" asks for the list.
  const open = hasAny(text, ['what', 'which', 'how', 'ai'])
  if (!open && / (do you know|(do|did|can|have) you (ever )?(use|used)|familiar with|experience with|work with|worked with) /.test(text))
    return { text: "That one isn't on my skills list. Here is everything I do use, with where I used it.", action: { kind: 'section', id: 'skills' }, panel: 'skills' }

  let best: SectionId | undefined
  let bestScore = 0
  for (const { id, words } of KEYWORDS) {
    const score = words.reduce((s, w) => (has(text, w) ? s + w.length : s), 0)
    if (score > bestScore) {
      best = id
      bestScore = score
    }
  }
  if (best) return sectionAnswer(best)

  return {
    text: "I don't have an answer for that one. Try my projects, skills, experience or contact, or ask about a tool like Python or YOLO.",
  }
}

export function sectionIntro(id: SectionId): Answer {
  return sectionAnswer(id)
}
