import { portfolio } from '../content/profile'
import type { NodeDef } from './rig'

const { experience, skills, projects, milestones } = portfolio

/**
 * The eight destinations that float around the portrait. `at` is
 * [x, y] as a fraction of the view at depth z, so the columns hug the screen
 * edges on any aspect ratio while still moving in 3D when the camera orbits.
 */
export const NODES: NodeDef[] = [
  { id: 'about', label: 'About me', meta: 'Who I am', at: [-0.8, 0.36, 0.6] },
  { id: 'experience', label: 'Experience', meta: `${experience.length} roles and builds`, at: [-0.83, 0.08, 0.9] },
  { id: 'skills', label: 'Skills', meta: `${skills.length} areas`, at: [-0.8, -0.2, 1.2] },
  { id: 'game', label: 'Play the game', meta: 'Swing through my city', at: [-0.74, -0.48, 1.5] },
  { id: 'projects', label: 'Projects', meta: `${projects.length} built`, at: [0.8, 0.36, 0.6] },
  { id: 'achievements', label: 'Achievements', meta: `${milestones.length} milestones`, at: [0.83, 0.08, 0.9] },
  { id: 'contact', label: 'Contact', meta: 'Email, phone, LinkedIn', at: [0.8, -0.2, 1.2] },
  { id: 'ride', label: 'Ride the city', meta: 'A bike tour of my work', at: [0.74, -0.48, 1.5] },
]
