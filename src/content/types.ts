/** Shapes for everything the portfolio shows. Edit the data in profile.ts. */

export interface Identity {
  name: string
  /** First line / second line of the hero title. */
  nameLines: [string, string]
  monogram: string
  roles: string[]
  /** One sentence under the name: what he builds. */
  headline: string
  intro: string
  current: { title: string; organization: string }
  location?: string
}

export interface About {
  paragraphs: string[]
  careerInterests: string[]
  technicalInterests: string[]
  /** Life outside work. */
  personalInterests: string[]
}

export interface ExperienceItem {
  id: string
  title: string
  organization: string
  kind: 'employment' | 'project'
  /** Free text such as "Sep 2026". Leave undefined when unknown. */
  start?: string
  end?: string
  current?: boolean
  summary?: string
  highlights: string[]
  technologies: string[]
  /** Project this entry links to, if any. */
  projectId?: string
}

export interface EducationItem {
  id: string
  school: string
  qualification: string
  field?: string
  start?: string
  end?: string
}

export interface SkillTech {
  name: string
  /** Where this skill was actually used. */
  evidence: string
}

export interface SkillZone {
  id: string
  name: string
  /** Hex colour used for the zone in 3D and UI. */
  color: string
  summary: string
  technologies: SkillTech[]
  projectIds: string[]
}

export interface ProjectImage {
  src: string
  alt: string
  caption: string
  /** Narrow screenshots (phones) are laid out differently. */
  orientation?: 'landscape' | 'portrait'
}

export interface Project {
  id: string
  name: string
  tagline: string
  categories: string[]
  period?: string
  status: string
  description: string
  problem: string
  contribution: string[]
  technologies: string[]
  images: ProjectImage[]
  /** Illustrated cover used when there are no screenshots. */
  art?: 'clips' | 'sentiment' | 'launch' | 'studio' | 'explainer' | 'autopilot'
  repoUrl?: string
  liveUrl?: string
  /** Button text for liveUrl. "Live demo" when missing. */
  liveLabel?: string
}

export interface Milestone {
  id: string
  title: string
  detail: string
  kind: 'career' | 'project' | 'certification' | 'learning'
  date?: string
  /** Where a visitor can verify it, such as a certificate page. */
  url?: string
}

export interface ContactLink {
  label: string
  url: string
  kind: 'linkedin' | 'github' | 'email' | 'phone' | 'document' | 'website' | 'youtube' | 'other'
}

export interface Contact {
  /** Leave empty to hide email everywhere. */
  email: string
  /** Path of a downloadable CV in public/, if there is one. */
  cvUrl?: string
  links: ContactLink[]
}

/** A YouTube channel Pratik runs. */
export interface Channel {
  id: string
  name: string
  /** The @handle, as YouTube shows it. */
  handle: string
  url: string
  /** A few words, for lists. */
  tagline: string
  /** What the channel shows and how its videos are made. */
  about: string
  /** The portfolio project behind it, if any. */
  projectId?: string
}

/** One fact for someone hiring, with the place on the site that backs it up. */
export interface BriefFact {
  title: string
  detail: string
  /** Link text. */
  action: string
  /** Opens this project, or else travels to this section. */
  projectId?: string
  section?: string
}

export interface Portfolio {
  identity: Identity
  brief: BriefFact[]
  about: About
  experience: ExperienceItem[]
  education: EducationItem[]
  skills: SkillZone[]
  projects: Project[]
  milestones: Milestone[]
  channels: Channel[]
  contact: Contact
}
