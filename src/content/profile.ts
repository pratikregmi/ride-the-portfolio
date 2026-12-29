import type { Portfolio } from './types'

/**
 * ALL portfolio content lives here. Every section, the skills universe and the
 * Web Explorer game read from this one object.
 *
 * Rule: only add facts you can stand behind. Sections with empty arrays are
 * hidden automatically, so leaving something empty is always safe.
 *
 * Where each fact comes from:
 *  - Role, highlights, education, skills, certifications, contact details and
 *    the Sentiment Analysis and SpaceX projects: Pratik's CV (Dec 2026).
 *  - Satisfying AI Clipper: its README and git history (Nov to Dec 2026).
 *    Viral Factory (trend discovery and script drafting): its README.
 *  - New Vision Mobile Center (repo darpan-mobile-hub): its README, CLAUDE.md,
 *    code, test run (79 passing) and git history (43 commits, Nov to Dec 2026);
 *    screenshots taken from the live site in Dec 2026.
 *  - AI Motion Studio: the public repo plus the working copy on Pratik's Mac
 *    (pipeline code and the 30-second test render in output/).
 *  - Explained Visually, the clipper repo: their public READMEs on github.com/pratikregmi.
 *  - SpaceX accuracy and tuning, sentiment repo: READMEs on github.com/Pratik-rgp1.
 *  - YatraOne: its repository (README, requirements, package.json, git history).
 *  - The QA-review agent at MISUMI, RAG and vector databases, YouTube content
 *    and interests: stated by Pratik.
 *  - YouTube channels: links given by Pratik.
 *  - Fun Facts AI: its README, autopilot.py and the log of the run of 27 Dec 2026
 *    (funfacts/shorts-gen on his Mac). See runs.ts.
 *  - Explained Visually, Dec 2026 update: ai_explainer.py, config and the saved
 *    outputs in his AI:ML-Explainer folder (11 videos, 8 of them with 4 Shorts).
 *  - YatraOne, Dec 2026 update: the working copy of the repository. Its backend
 *    tests: 211, run on 28 Dec 2026.
 *
 * Repo links are only set where the public repo shows the work described here.
 * YatraOne, Fun Facts AI and AI Motion Studio get theirs once their latest work is pushed.
 *
 * Game badges: the first BADGES_PER_ZONE skills of each zone (see
 * src/game/gameContent.ts), so put a zone's headline skills first.
 */
export const portfolio: Portfolio = {
  identity: {
    name: 'Pratik Regmi',
    nameLines: ['Pratik', 'Regmi'],
    monogram: 'PR',
    roles: ['AI Engineer', 'Software Developer', 'Technology Enthusiast'],
    headline: 'I build AI that runs end to end and checks its own work.',
    intro:
      'I work with large language models: AI agents and agentic workflows, RAG, prompt engineering and document AI. After hours I build local-AI video pipelines and complete products.',
    current: { title: 'Junior AI Engineer', organization: 'MISUMI Nepal' },
    location: 'Kathmandu, Nepal',
  },

  brief: [
    {
      title: '90% extraction accuracy',
      detail: 'Engineering catalogs turned into structured data at MISUMI Nepal, with GPT-5.6 and Gemini.',
      action: 'See the role',
      section: 'experience',
    },
    {
      title: 'An AI agent for QA review',
      detail: 'It maps the codebase as a graph, works out what changed and sends QA a report.',
      action: 'See the role',
      section: 'experience',
    },
    {
      title: 'A live store, built alone',
      detail: 'A phone shop in Butwal: accounts, staff roles, stock and orders. 79 unit tests gate each deploy.',
      action: 'Open the project',
      projectId: 'new-vision',
    },
  ],

  about: {
    paragraphs: [
      "I'm Pratik Regmi, a Junior AI Engineer at MISUMI Nepal in Kathmandu. I build applied AI with large language models: AI agents and agentic workflows, RAG systems on vector databases, prompt engineering, and document AI that turns complex files into structured data.",
      'At MISUMI Nepal I built an AI agent for QA review: it maps the whole codebase as a graph, works out what changed, and writes the report QA reviews. I also work on our document-AI pipeline, which turns engineering catalogs into structured data with vision models, OCR and the latest LLMs, GPT-5.6 and Gemini, at 90% extraction accuracy.',
      'Outside work I ship complete products. New Vision Mobile Center is a live online store for a phone shop in Butwal that I built end to end, from email-verified sign-up to order emails. YatraOne is a tourism marketplace for Nepal.',
      'I also build AI tools for video. Satisfying AI Clipper runs sentiment analysis with a local LLM to find the funniest, most gripping moments in a long video and cut only the best few into Shorts, Fun Facts AI goes from finding a story to uploading the Short with one command, and Explained Visually turns one script into a 70-second explainer and four Shorts. I make content for YouTube.',
      'I studied Computer Science at The British College in Kathmandu and completed IBM data science training on Coursera. Away from the keyboard I ride, travel and explore new places, and I like making creative things.',
    ],
    careerInterests: [
      'AI agents and agentic workflows',
      'LLM applications and RAG',
      'Document intelligence',
      'AI tools for content creators',
      'Shipping complete products',
    ],
    technicalInterests: [
      'Agentic AI',
      'Retrieval-augmented generation',
      'Prompt engineering',
      'Vision-language models',
      'Local LLMs',
      'Generative video pipelines',
      'Python APIs and data pipelines',
    ],
    personalInterests: ['Riding', 'Travelling', 'Exploring new places', 'Creative work', 'Making YouTube content'],
  },

  experience: [
    {
      id: 'misumi',
      title: 'Junior AI Engineer',
      organization: 'MISUMI Nepal',
      kind: 'employment',
      start: 'Jul 2025',
      current: true,
      summary: 'LLM pipelines and AI agents for document intelligence and automated QA review, in Kathmandu.',
      highlights: [
        'Worked on an end-to-end pipeline that turns mechanical engineering PDF catalogs into structured data, reaching 90% extraction accuracy with the latest models, GPT-5.6 and Gemini.',
        'Built an AI agent for QA review: it maps the whole repository as a code graph, works out what changed in each update, and sends QA a ready-to-review report, using ChatGPT and Gemini.',
        'Worked across the document-AI pipeline: layout detection with local YOLO models, OCR, LLM extraction, page linking and context memory that cuts repeat API calls.',
        'Packaged the pipeline in Docker and deployed it on AWS with the AI team leads.',
      ],
      technologies: ['Python', 'GPT-5.6', 'Gemini', 'AI agents', 'Code graph', 'YOLO', 'OCR', 'Docker', 'AWS'],
    },
    {
      id: 'satisfying-ai',
      title: 'Builder, independent project',
      organization: 'Satisfying AI Clipper',
      kind: 'project',
      start: 'Nov 2026',
      current: true,
      summary: 'Sentiment analysis with a local LLM picks the best moments of a long video and cuts them into Shorts.',
      highlights: [
        'Built a resumable 13-stage pipeline: transcribe, detect scenes, find moments, check frames with a vision model, score, and render 1080 × 1920 Shorts.',
        'Sentiment analysis with a local LLM finds the funny and hilarious, tense and suspenseful, surprising and emotional moments in a long video. Only the top few, at most five, become Shorts, each with the reason it was picked.',
        'Picks clips meant to hook and hold viewers on YouTube Shorts and other short-video platforms, and writes a title, description and hashtags for each.',
      ],
      technologies: ['Python', 'FastAPI', 'React', 'faster-whisper', 'Ollama', 'FFmpeg'],
      projectId: 'satisfying-ai',
    },
    {
      id: 'new-vision',
      title: 'Builder, end to end',
      organization: 'New Vision Mobile Center',
      kind: 'project',
      start: 'Nov 2026',
      end: 'Dec 2026',
      summary: 'A live online store and stock system for a phone shop in Butwal.',
      highlights: [
        'Built and shipped the whole store alone: 43 commits from the first screen to a live Vercel deployment.',
        'Email sign-up that must be verified before sign-in, Google sign-in, and staff roles enforced by Firestore security rules.',
        'Orders with pickup or delivery, stock that follows confirmed and cancelled orders, and order emails from a serverless function.',
        '79 unit tests, a type check and a build run before every deploy.',
      ],
      technologies: ['React', 'TypeScript', 'Firebase', 'Vercel', 'Tailwind CSS'],
      projectId: 'new-vision',
    },
    {
      id: 'yatraone',
      title: 'Builder, independent project',
      organization: 'YatraOne',
      kind: 'project',
      start: 'Sep 2026',
      current: true,
      summary: 'A Nepal tourism marketplace, designed and built end to end.',
      highlights: [
        'Designed a feature-based FastAPI backend (router, service, repository, model) on SQLAlchemy 2, Pydantic v2 and Alembic migrations.',
        'Built token authentication: Argon2 password hashing, rotating refresh tokens in httpOnly cookies with reuse detection, and CSRF double-submit protection.',
        'Shipped provider onboarding, admin-reviewed verification, a booking workflow with overlap protection, messages, reviews and an admin audit log.',
        'Building Ask YatraOne: plain-words search where rules read the sentence first, a local LLM may fill the gaps, and code checks every value.',
        'Built the React 19 and TypeScript frontend: destination guides, stays, rentals, a trip planner, stories and an admin console.',
        'Kept quality gates on every change: more than 200 backend tests, ruff, oxlint and GitHub Actions CI.',
      ],
      technologies: ['Python', 'FastAPI', 'SQLAlchemy', 'React', 'TypeScript'],
      projectId: 'yatraone',
    },
  ],

  education: [
    {
      id: 'british-college',
      school: 'The British College, Thapathali, Kathmandu',
      qualification: 'Bachelor of Honours in Computer Science',
      start: '2021',
      end: '2024',
    },
    {
      id: 'kmss',
      school: 'Kathmandu Model Secondary School',
      qualification: 'Higher Secondary Education (+2 Science)',
      start: '2019',
      end: '2020',
    },
  ],

  skills: [
    {
      id: 'ai',
      name: 'AI & LLMs',
      color: '#ff3b4e',
      summary: 'Language models in real work: AI agents and agentic workflows, RAG, prompt engineering, structured output and local models.',
      technologies: [
        {
          name: 'AI agents & agentic workflows',
          evidence: 'QA review at MISUMI Nepal: an agent maps the repository as a code graph, explains what changed and reports to QA. Fun Facts AI finds a story, writes it, checks it and publishes the video with one command.',
        },
        { name: 'RAG', evidence: 'Retrieval-augmented generation projects that ground LLM answers in retrieved documents.' },
        { name: 'GPT-5.6 & Gemini', evidence: 'The latest models behind catalog data extraction at MISUMI Nepal, at 90% extraction accuracy.' },
        {
          name: 'Prompt engineering',
          evidence: 'Extraction prompts at MISUMI Nepal; moment-scoring and YouTube metadata prompts in Satisfying AI Clipper.',
        },
        { name: 'Vector databases', evidence: 'Embedding storage and similarity search behind my RAG projects.' },
        {
          name: 'Structured outputs',
          evidence: 'Catalog pages become structured data at MISUMI Nepal; AI Motion Studio has a local model write each story as JSON that must match a schema; Ask YatraOne checks every filter a model suggests.',
        },
        {
          name: 'Local LLMs (Ollama)',
          evidence: 'qwen3.5:4b runs the sentiment analysis and scores moments in Satisfying AI Clipper; qwen3:8b writes the scripts in Fun Facts AI and checks them against the source article.',
        },
        { name: 'ChatGPT', evidence: 'One of the models behind the QA-review agent at MISUMI Nepal.' },
        { name: 'LangChain', evidence: 'Part of my toolkit for LLM applications and RAG.' },
        { name: 'Hugging Face', evidence: 'Chatbot projects built on Hugging Face models (on my GitHub).' },
      ],
      projectIds: ['fun-facts-ai', 'satisfying-ai', 'ai-motion-studio', 'sentiment-app'],
    },
    {
      id: 'vision',
      name: 'Document AI & Vision',
      color: '#ffb547',
      summary: 'Read complex pages the way people do: find the layout first, then extract.',
      technologies: [
        { name: 'YOLO layout detection', evidence: 'Finds and crops tables, text blocks and figures on catalog pages at MISUMI Nepal.' },
        { name: 'OCR', evidence: 'Part of the multimodal catalog extraction workflow at MISUMI Nepal.' },
        {
          name: 'Table extraction',
          evidence: 'Specification tables extracted from engineering PDF catalogs at MISUMI Nepal.',
        },
        { name: 'Vision-language models', evidence: 'Checks shortlisted video frames before scoring in Satisfying AI Clipper.' },
        { name: 'Docling', evidence: 'Document layout analysis alongside YOLO; a Docling pipeline in my mechanical-pdf-parser repo.' },
        { name: 'OpenCV', evidence: 'Scene detection with PySceneDetect in Satisfying AI Clipper.' },
        { name: 'Image segmentation', evidence: 'Apple Vision cuts characters out of generated scenes for animation in AI Motion Studio.' },
      ],
      projectIds: ['satisfying-ai', 'ai-motion-studio'],
    },
    {
      id: 'content',
      name: 'Content Automation',
      color: '#b98cff',
      summary: 'AI pipelines that turn footage, topics and scripts into finished videos.',
      technologies: [
        { name: 'Video clipping', evidence: 'Satisfying AI Clipper renders the best moments of a long video as 1080 × 1920 Shorts.' },
        {
          name: 'Speech-to-text (Whisper)',
          evidence: 'faster-whisper transcribes every video in Satisfying AI Clipper; whisper.cpp times the captions in AI Motion Studio.',
        },
        { name: 'Text-to-speech', evidence: 'Kokoro-82M voices Fun Facts AI and Explained Visually; character voices narrate AI Motion Studio stories.' },
        {
          name: 'Sentiment analysis',
          evidence: 'A local LLM finds funny, hilarious, tense and suspenseful moments in long videos for Satisfying AI Clipper; BERT-based sentiment web app.',
        },
        {
          name: 'YouTube content generation',
          evidence: 'Titles, descriptions and hashtags for every Short and explainer; Fun Facts AI finds its own topics and uploads the finished video.',
        },
        { name: 'Image generation', evidence: 'Draw Things draws every scene of an AI Motion Studio story, locally.' },
        { name: 'Remotion & Blender', evidence: 'Remotion renders Fun Facts AI and AI Motion Studio videos; Blender and Eevee render Explained Visually.' },
        { name: 'FFmpeg', evidence: 'Cuts and renders vertical Shorts in Satisfying AI Clipper; mixes narration in AI Motion Studio.' },
        { name: 'yt-dlp', evidence: 'Imports videos from a link in Satisfying AI Clipper.' },
      ],
      projectIds: ['fun-facts-ai', 'explained-visually', 'satisfying-ai', 'ai-motion-studio', 'sentiment-app'],
    },
    {
      id: 'data',
      name: 'Data Science & ML',
      color: '#36e0c2',
      summary: 'From raw data to a model, and a dashboard someone can explore.',
      technologies: [
        {
          name: 'Scikit-learn',
          evidence: 'Tuned logistic regression, KNN, SVM and decision trees with GridSearchCV for the SpaceX landing predictor.',
        },
        { name: 'Pandas & NumPy', evidence: 'Data wrangling for the SpaceX landing predictor and my other data projects.' },
        { name: 'EDA & feature engineering', evidence: 'SQL and Pandas analysis of launch sites, orbit types and outcomes.' },
        { name: 'Plotly Dash', evidence: 'Interactive results dashboard for the SpaceX landing predictor.' },
        { name: 'Matplotlib & Seaborn', evidence: 'Visual analysis across my data science projects.' },
        { name: 'Folium', evidence: 'Interactive maps of launch sites and launch patterns.' },
      ],
      projectIds: ['spacex-landing'],
    },
    {
      id: 'backend',
      name: 'Backend & Web',
      color: '#3d7bff',
      summary: 'The APIs and apps around the models, built end to end and shipped.',
      technologies: [
        { name: 'Python', evidence: 'My main language: MISUMI pipelines, Satisfying AI Clipper and YatraOne.' },
        { name: 'FastAPI', evidence: 'The backends of YatraOne and Satisfying AI Clipper.' },
        {
          name: 'React & TypeScript',
          evidence: 'New Vision Mobile Center, YatraOne and Satisfying AI Clipper; Next.js in AI Motion Studio.',
        },
        {
          name: 'Auth & access control',
          evidence: 'Argon2, JWT and rotating refresh tokens in YatraOne; verified-email sign-in and Firestore role rules in New Vision Mobile Center.',
        },
        { name: 'Firebase', evidence: 'Auth, Cloud Firestore and security rules behind New Vision Mobile Center.' },
        {
          name: 'Serverless functions',
          evidence: 'Vercel functions send order emails and serve a CDN-cached catalogue for New Vision Mobile Center.',
        },
        { name: 'SQLAlchemy 2', evidence: 'The data layer in YatraOne and Satisfying AI Clipper.' },
        { name: 'Flask', evidence: 'The sentiment analysis web app.' },
        { name: 'REST APIs', evidence: 'SpaceX REST API data collection; the YatraOne and Satisfying AI Clipper APIs.' },
      ],
      projectIds: ['new-vision', 'yatraone', 'satisfying-ai', 'sentiment-app'],
    },
    {
      id: 'cloud',
      name: 'Data, Cloud & Tools',
      color: '#9ae66e',
      summary: 'Where the work runs, and how it stays reliable.',
      technologies: [
        { name: 'AWS (EC2, S3)', evidence: 'Catalog processing deployed on AWS with the MISUMI Nepal AI team.' },
        { name: 'Docker', evidence: 'The catalog extraction pipeline at MISUMI Nepal is packaged in Docker and deployed on AWS; Docker Compose for PostgreSQL and Redis in AI Motion Studio.' },
        { name: 'SQL', evidence: 'EDA in the SpaceX project; PostgreSQL and SQLite in YatraOne.' },
        {
          name: 'Testing & CI',
          evidence: 'More than 200 pytest tests and GitHub Actions in YatraOne; 79 unit tests run before every New Vision deploy; unittest in the sentiment app.',
        },
        { name: 'Git & GitHub', evidence: 'Version control on every project.' },
        { name: 'Job queues (BullMQ, Redis)', evidence: 'Each AI Motion Studio stage runs as a queued, retryable job.' },
        { name: 'Vercel', evidence: 'New Vision Mobile Center is deployed there, with security headers and checks on every build.' },
        { name: 'Web scraping', evidence: 'Falcon 9 launch records scraped from Wikipedia with BeautifulSoup.' },
        { name: 'Jupyter & Colab', evidence: 'Notebooks for data science work.' },
      ],
      projectIds: ['new-vision', 'ai-motion-studio', 'spacex-landing', 'yatraone'],
    },
  ],

  projects: [
    {
      id: 'fun-facts-ai',
      name: 'Fun Facts AI',
      tagline: 'One command, from finding a story to the uploaded Short',
      categories: ['AI', 'Content'],
      period: 'Dec 2026 to present',
      status: 'Running, with a YouTube channel',
      description:
        'One command finds a true story, writes the script, checks it, voices and animates it, and uploads the finished Short to YouTube. Topics come from Wikipedia and Google Trends. The models run on the laptop. On 27 December 2026 one run took 17 minutes 45 seconds from start to upload.',
      problem:
        'A model that writes on its own also makes things up. So nothing gets made until a script passes: checks in code for length, names, years and numbers, then a sentence-by-sentence comparison with the source article. A script that keeps failing is dropped and the next topic is tried.',
      contribution: [
        "Topic finder: Wikipedia's On this day and most-read pages, Google Trends and a list of evergreen stories, ranked by fit and interest.",
        'Script writer with a local LLM (qwen3:8b on Ollama) that works only from the article. Each topic gets four attempts, and the reasons for a rejection go into the next one.',
        'Fact check per sentence. In the run of 27 December it turned down five topics before a script passed with 12 of 12 sentences supported.',
        'Scene planning by a second local model, checked against the words that are actually spoken.',
        'Kokoro voice, faster-whisper word timings, a three.js cartoon engine drawn in headless Chrome, music and effects synthesized with NumPy, and the final render in Remotion.',
        'Upload through YouTube Studio with Playwright: it refuses to run on the wrong channel, saves the video as private first and logs each step.',
      ],
      technologies: ['Python', 'Ollama (qwen3:8b)', 'Kokoro TTS', 'faster-whisper', 'Playwright', 'three.js', 'Remotion', 'NumPy', 'FFmpeg'],
      images: [
        {
          src: '/projects/fun-facts-ai/tulips.jpg',
          alt: 'A cartoon man in blue beside a fence, with 1634 on a yellow sign and the caption Netherlands',
          caption: 'Tulips That Cost More Than a House: made and uploaded by one command, 1080 × 1920.',
          orientation: 'portrait',
        },
        {
          src: '/projects/fun-facts-ai/tulips-crowd.jpg',
          alt: 'A group of cartoon people on a green hill under a blue sky, with the caption On as a',
          caption: 'Another scene from the same Short.',
          orientation: 'portrait',
        },
      ],
      art: 'autopilot',
      liveUrl: 'https://youtube.com/shorts/5AiQ8OjDdcI',
      liveLabel: 'Watch the Short',
    },
    {
      id: 'satisfying-ai',
      name: 'Satisfying AI Clipper',
      tagline: 'Local LLM sentiment analysis turns long videos into Shorts',
      categories: ['AI', 'Content', 'Full-stack'],
      period: 'Nov 2026 to present',
      status: 'Working prototype',
      description:
        'Paste a link to a long video and a local LLM runs sentiment analysis on its transcript, looking for funny and hilarious, tense and suspenseful, surprising, emotional and satisfying moments. The same local model checks frames from the strongest candidates, and only the top few, at most five per video, are rendered as 1080 × 1920 Shorts. Each comes with a score, the reason it was picked, and a ready-to-use YouTube title, description and hashtags. The aim is clips that hook and hold viewers on YouTube Shorts and other short-video platforms.',
      problem:
        'Cutting Shorts from long videos by hand is slow, and most clipping tools depend on paid cloud AI. This one runs on a laptop with no paid AI API, follows the feeling of the video instead of cutting at fixed times, and explains every pick so a creator can trust it or reject it.',
      contribution: [
        'Built the whole app: a FastAPI and SQLAlchemy backend, a React and TypeScript frontend, and a resumable 13-stage processing pipeline.',
        'Sentiment analysis with a local LLM (Ollama running qwen3.5:4b): it reads the transcript three minutes at a time for funny, hilarious, tense, suspenseful, surprising, emotional and satisfying moments, and keeps the build-up and the payoff together.',
        'Selective by design: only the top moments become Shorts, at most five per long video, best first, with overlaps removed. A moment needs 60 out of 100 to pass.',
        'Explained scores for hook, humor, storytelling, visual interest, completeness and dialogue, so the picks favour clips that keep viewers watching.',
        'Kept vision checks cheap: in one real run on a 30-minute video, 39 frames needed a vision check instead of all 490 scenes.',
        'Writes a YouTube title, description and hashtags for every Short.',
      ],
      technologies: [
        'Python 3.13',
        'FastAPI',
        'faster-whisper',
        'Ollama (qwen3.5:4b)',
        'FFmpeg',
        'PySceneDetect',
        'OpenCV',
        'yt-dlp',
        'SQLAlchemy 2',
        'React 19',
        'TypeScript',
        'pytest',
      ],
      images: [],
      art: 'clips',
      repoUrl: 'https://github.com/pratikregmi/satisfying-ai-clipper',
    },
    {
      id: 'new-vision',
      name: 'New Vision Mobile Center',
      tagline: 'A live online store, built end to end',
      categories: ['Full-stack'],
      period: 'Nov 2026 to Dec 2026',
      status: 'Live',
      description:
        'An online store and stock system for New Vision Mobile Center, a phone shop in Butwal (it started as Darpan Mobile Hub, the name the repository keeps). Shoppers browse phones and accessories with live stock, compare models, turn products in 3D and order for pickup or delivery. The owner and staff run the catalogue, stock and orders from a dashboard.',
      problem:
        'A small shop needed its real stock online without running a server: shoppers see what is actually in the store, staff update it in seconds, and every role can do only what it should.',
      contribution: [
        'Built and shipped the whole product alone: 43 commits from the first screen to a live Vercel deployment.',
        'Accounts with Firebase Auth: email sign-up that must be verified before sign-in, plus Google sign-in.',
        'Role-based access for the owner, branch managers, sales and stock staff, enforced by Firestore security rules, not only by the UI.',
        'Orders with pickup or delivery and order tracking. Confirming an order takes its items out of stock, cancelling returns them, and a serverless function emails the customer and the shop.',
        'Cheap at scale: the catalogue comes from a CDN-cached serverless function plus a live query for products changed since, so a visit costs a few database reads instead of one per product.',
        'Product pages with a zoomable gallery, a drag-to-turn 3D view, customer reviews (verified email required) and WhatsApp inquiries that carry the product link.',
        '79 unit tests, a type check and a production build run before every deploy.',
      ],
      technologies: [
        'React 19',
        'TypeScript',
        'Vite',
        'Tailwind CSS 4',
        'Firebase Auth',
        'Cloud Firestore',
        'Security rules',
        'Vercel functions',
        'Nodemailer',
        'Cloudinary',
        'Motion',
        'Node test runner',
      ],
      images: [
        {
          src: '/projects/new-vision/home.jpg',
          alt: 'New Vision Mobile Center home page: the headline Technology. Elevated. beside two phones, with Explore Collection and Shop Now buttons',
          caption: 'The live home page.',
        },
        {
          src: '/projects/new-vision/product.jpg',
          alt: 'A product page with a large phone photo, price, stock left, colour choice, Add to cart, Ask on WhatsApp, Compare and Save',
          caption: 'A product page with live stock, colours, compare and WhatsApp inquiry.',
        },
        {
          src: '/projects/new-vision/register.jpg',
          alt: 'The Create Account dialog asking for name, phone, email and password, with the note Verify your email to activate your account and a Continue with Google button',
          caption: 'Sign-up: the account works only after the email is verified. Google sign-in is the other way in.',
        },
        {
          src: '/projects/new-vision/mobile-home.jpg',
          alt: 'The store home page on a phone-sized screen',
          caption: 'Built mobile first, down to 320 px wide.',
          orientation: 'portrait',
        },
      ],
      liveUrl: 'https://darpan-mobile-hub.vercel.app/',
    },
    {
      id: 'ai-motion-studio',
      name: 'AI Motion Studio',
      tagline: 'A topic in, a narrated cartoon short out, on a laptop',
      categories: ['AI', 'Content'],
      period: 'Nov 2026',
      status: 'In progress',
      description:
        'A local-first studio for short animated stories. Give it a topic, a lesson and a length, and a queue of workers writes the story, draws every scene, voices the characters, times the captions and renders a vertical video.',
      problem:
        'Even a short animated story needs a writer, an illustrator, voice actors and an editor. This chains models that run on the laptop, so one person can go from an idea to a finished video.',
      contribution: [
        'A BullMQ and Redis job pipeline in five stages (story, scene pictures, narration, animation, render) with a live progress monitor in the Next.js app.',
        'A local LLM (Ollama) writes the story as JSON that must match a schema, so every later stage gets clean input.',
        'Scene pictures from local image generation (Draw Things), with characters cut out by Apple Vision so they can move.',
        'Narration with a voice per character and FFmpeg, word-level caption timing from whisper.cpp, and the final video rendered with Remotion.',
        'The first end-to-end test render: a 30-second, 1080 × 1920 video.',
        'A pnpm and Turborepo monorepo with shared packages, typed AI provider adapters and a Prisma data model.',
      ],
      technologies: [
        'TypeScript',
        'Next.js',
        'BullMQ',
        'Redis',
        'Ollama',
        'Draw Things',
        'Apple Vision',
        'whisper.cpp',
        'FFmpeg',
        'Remotion',
        'Zod',
        'Prisma',
        'Docker',
        'Turborepo',
      ],
      images: [
        {
          src: '/projects/ai-motion-studio/frame.jpg',
          alt: 'A frame from an AI Motion Studio render: two illustrated rabbits among carrots, with the scene title The Big Find',
          caption: 'A frame from the first end-to-end test render (30 seconds, 1080 × 1920). Story, picture and title were all made by the pipeline.',
          orientation: 'portrait',
        },
      ],
      art: 'studio',
    },
    {
      id: 'explained-visually',
      name: 'Explained Visually',
      tagline: 'One script in, a 70-second AI explainer and four Shorts out',
      categories: ['AI', 'Content'],
      period: 'Dec 2026 to present',
      status: '11 videos rendered',
      description:
        'A code-driven studio for AI and tech explainers. One command turns a written script into a 70-second widescreen video and four vertical Shorts: Kokoro records the voice, word timings drive an automatic Blender scene, and it is rendered wide and vertical. A title, description and hashtags are written beside the videos.',
      problem:
        'Explainer videos usually mean hours of hand animation and syncing. Here the script drives the voice, the animation timing and the captions, so a video can be rebuilt from text.',
      contribution: [
        'One command for the whole job: check the script, record the Kokoro voice, time every word, build the Blender scene, render, verify and cut the Shorts.',
        'Scenes are laid out from the script, so diagrams and on-screen text follow the narration without hand animation.',
        'Two renders from one scene: 1920 × 1080 and 1080 × 1920. One run on 17 December 2026 took 32 minutes 56 seconds for all five videos.',
        '11 videos so far, on topics such as how a GPU runs AI and how ChatGPT reads your words. Eight of them come with four Shorts.',
        'In progress: a topic finder and a script writer that checks its sentences against a source article.',
      ],
      technologies: ['Python 3.12', 'Blender', 'Kokoro-82M TTS', 'FFmpeg', 'Word timings'],
      images: [
        {
          src: '/projects/explained-visually/attention.jpg',
          alt: 'Step 3, attention: the words of two sentences linked by arcs, bank tied to river in one and to paid in the other',
          caption: 'How ChatGPT Reads Your Words: attention, drawn by the pipeline.',
        },
        {
          src: '/projects/explained-visually/map-of-meaning.jpg',
          alt: 'Step 2, a map of meaning: dots for cat, dog, puppy, pizza, burger, car and bus, with similar words close together',
          caption: 'Similar words sit close together: embeddings in the same video.',
        },
        {
          src: '/projects/explained-visually/short-2.jpg',
          alt: 'A vertical Short: Step 2, a tiny guard chip, with a drawing of a small neural network',
          caption: 'One of the four Shorts made from How Your Phone Hears Its Wake Word.',
          orientation: 'portrait',
        },
      ],
      art: 'explainer',
      repoUrl: 'https://github.com/pratikregmi/explained-visually',
    },
    {
      id: 'yatraone',
      name: 'YatraOne',
      tagline: 'A tourism marketplace for Nepal',
      categories: ['Full-stack'],
      period: 'Sep 2026 to present',
      status: 'In active development',
      description:
        'YatraOne connects travellers with local guides, sherpas, trekking guides, porters and drivers. Travellers discover providers by category, language, region and price, plan trips and share them, message guides, and send booking requests that providers accept or decline. It can be installed as an app.',
      problem:
        'Finding and booking trustworthy local guides and porters in Nepal is fragmented. YatraOne puts discovery, booking and verification in one place, and only shows a trust label when it comes from an approved verification record.',
      contribution: [
        'Designed and built the whole system, backend and frontend.',
        'Authentication with Argon2, JWT access tokens, rotating refresh tokens with reuse detection, and CSRF protection.',
        'Provider onboarding, availability calendars and admin-reviewed verification.',
        'Booking workflow (requested, accepted, declined, cancelled, completed) with overlap protection.',
        'Destination guides with trek routes, permits, fees and seasons, plus stays, rentals, local experiences, a trip planner, safety information, stories and an admin console.',
        'Ask YatraOne, in progress: type a plain sentence and rules turn it into filters. An optional local LLM fills the gaps, every value it suggests is checked, and it never sees the listings.',
        'A layered (hexagonal) backend with more than 200 tests, one of which checks the architecture itself.',
      ],
      technologies: [
        'Python',
        'FastAPI',
        'SQLAlchemy 2',
        'Pydantic v2',
        'Alembic',
        'React 19',
        'TypeScript',
        'Vite',
        'Ollama',
        'pytest',
        'GitHub Actions',
      ],
      images: [
        {
          src: '/projects/yatraone/route.png',
          alt: 'YatraOne destination page showing the Annapurna Circuit route from Chame to the Thorong La, with altitudes and side treks',
          caption: 'Destination guide: Annapurna Circuit route with altitudes and side treks.',
        },
        {
          src: '/projects/yatraone/stays.jpg',
          alt: 'YatraOne home page sections for places to stay and Nepali food',
          caption: 'Home page: places to stay and Nepali food.',
        },
        {
          src: '/projects/yatraone/mobile-route.png',
          alt: 'YatraOne route page on a phone-sized screen',
          caption: 'The same route guide on a phone.',
          orientation: 'portrait',
        },
      ],
    },
    {
      id: 'sentiment-app',
      name: 'Sentiment Analysis App',
      tagline: 'Text in, sentiment out, with a BERT-based model',
      categories: ['AI', 'Full-stack'],
      period: '2025',
      status: 'Complete',
      description:
        "A full-stack web app that classifies any text as positive, negative or neutral using IBM Watson's BERT-based NLP model, behind a clean HTML, CSS and JavaScript interface.",
      problem:
        'Make an NLP model usable by anyone through a simple web page, with code structured and tested the way production code is.',
      contribution: [
        "Integrated IBM Watson's BERT-based NLP model for positive, negative and neutral classification.",
        'Built the Flask backend and the HTML, CSS and JavaScript interface.',
        'Structured the code as modules, with unit tests using unittest.',
      ],
      technologies: ['Python', 'Flask', 'IBM Watson NLP (BERT)', 'HTML', 'CSS', 'JavaScript', 'unittest'],
      images: [],
      art: 'sentiment',
      repoUrl: 'https://github.com/Pratik-rgp1/sentiment-analysis',
    },
    {
      id: 'spacex-landing',
      name: 'Falcon 9 Landing Predictor',
      tagline: 'Will the booster land? A data science project',
      categories: ['AI', 'Data Science'],
      period: 'May 2025 to Jun 2025',
      status: 'Complete',
      description:
        'Collected SpaceX Falcon 9 launch data from the SpaceX REST API and Wikipedia, explored it with SQL and Pandas, and trained classifiers that predict whether the first-stage booster lands, with an interactive Plotly Dash dashboard and Folium maps.',
      problem:
        'Predict booster landing success from launch records, and make the analysis something anyone can explore instead of a static notebook.',
      contribution: [
        'Scraped and wrangled launch records with BeautifulSoup and the SpaceX REST API, and engineered binary landing-success labels.',
        'Ran EDA with SQL and Pandas across launch sites, orbit types and mission outcomes, and mapped launch patterns with Folium.',
        'Tuned logistic regression, KNN, SVM and decision tree classifiers with GridSearchCV and 10-fold cross-validation. Logistic regression did best, at 83.33% accuracy on the test set.',
        'Built an interactive Plotly Dash dashboard to explore the results.',
      ],
      technologies: ['Python', 'BeautifulSoup', 'Pandas', 'SQL', 'Scikit-learn', 'Plotly Dash', 'Folium'],
      images: [],
      art: 'launch',
      repoUrl: 'https://github.com/Pratik-rgp1/spacex-landing-prediction',
    },
  ],

  milestones: [
    {
      id: 'misumi-role',
      title: 'Junior AI Engineer at MISUMI Nepal',
      detail: 'Building LLM pipelines and AI agents: document intelligence for engineering catalogs and automated QA review.',
      kind: 'career',
      date: 'Since Jul 2025',
    },
    {
      id: 'extraction-accuracy',
      title: '90% extraction accuracy',
      detail: 'End-to-end extraction from mechanical engineering PDF catalogs with GPT-5.6 and Gemini at MISUMI Nepal.',
      kind: 'career',
    },
    {
      id: 'qa-agent',
      title: 'AI agent for QA review',
      detail: 'Code graph of the whole repository, change analysis and reports sent to QA, at MISUMI Nepal.',
      kind: 'career',
    },
    {
      id: 'new-vision-live',
      title: 'Shipped a live online store',
      detail: 'New Vision Mobile Center: verified-email accounts, staff roles, orders and order emails, live on Vercel.',
      kind: 'project',
      date: 'Nov 2026',
      url: 'https://darpan-mobile-hub.vercel.app/',
    },
    {
      id: 'fun-facts-run',
      title: 'From no topic to YouTube in 17m 45s',
      detail: 'One command: Fun Facts AI turned down five of its own stories, then made and uploaded the sixth.',
      kind: 'project',
      date: '27 Dec 2026',
      url: 'https://youtube.com/shorts/5AiQ8OjDdcI',
    },
    {
      id: 'ibm-data-science',
      title: 'IBM Data Science Professional Specialization',
      detail: 'Coursera, January to June 2025.',
      kind: 'certification',
      date: 'Jun 2025',
      url: 'https://www.coursera.org/account/accomplishments/specialization/certificate/IBY9PJWGA08R',
    },
    {
      id: 'ibm-capstone',
      title: 'Applied Data Science Capstone by IBM',
      detail: 'Coursera, May to June 2025.',
      kind: 'certification',
      date: 'Jun 2025',
      url: 'https://www.coursera.org/account/accomplishments/specialization/certificate/GDQIWNO4ZI1D',
    },
    {
      id: 'degree',
      title: 'Bachelor of Honours in Computer Science',
      detail: 'The British College, Thapathali, Kathmandu.',
      kind: 'learning',
      date: '2021 to 2024',
    },
    {
      id: 'clipper',
      title: 'Shorts from long videos, on a laptop',
      detail: 'Satisfying AI Clipper: local transcription, moment finding and vision scoring, with no paid AI API.',
      kind: 'project',
      date: 'Since Nov 2026',
    },
    {
      id: 'explainers',
      title: '11 explainers rendered from code',
      detail: 'Explained Visually: one script becomes a 70-second video and four Shorts, with Python, Blender and Kokoro TTS.',
      kind: 'project',
      url: 'https://github.com/pratikregmi/explained-visually',
    },
    {
      id: 'yatraone-build',
      title: 'Built YatraOne end to end',
      detail: 'From the first commit in September 2026 to a full marketplace: auth, bookings, messages, verification, reviews, rentals, trip planning and admin.',
      kind: 'project',
      date: 'Since Sep 2026',
    },
  ],

  channels: [
    {
      id: 'aiml-explainer',
      name: 'AIML Explainer',
      handle: '@AIMLExplainer',
      url: 'https://www.youtube.com/@AIMLExplainer/videos',
      tagline: 'AI and machine-learning explainers',
      about: 'AI and machine learning, explained in 70-second videos and Shorts, the kind Explained Visually makes from one script.',
      projectId: 'explained-visually',
    },
    {
      id: 'chaosreel',
      name: 'ChaosReel',
      handle: '@ChaosReel-g4g',
      url: 'https://www.youtube.com/@ChaosReel-g4g',
      tagline: 'Shorts picked by a local LLM',
      about: 'Satisfying, funny and gripping Shorts cut from long videos, the moments a local LLM picks in Satisfying AI Clipper.',
      projectId: 'satisfying-ai',
    },
    {
      id: 'fun-facts-ai',
      name: 'Fun Facts AI',
      handle: '@funfactsai-f8j',
      url: 'https://www.youtube.com/@funfactsai-f8j/shorts',
      tagline: 'animated fun-fact Shorts',
      about: 'Animated true stories from my own pipeline: one command finds a topic, writes and fact-checks the script, animates it and uploads the Short.',
      projectId: 'fun-facts-ai',
    },
  ],

  contact: {
    email: 'rpratik.regmi@gmail.com',
    cvUrl: '/Pratik-Regmi-CV.pdf',
    links: [
      {
        label: 'LinkedIn',
        url: 'https://www.linkedin.com/in/pratik-regmi-93ab07307/',
        kind: 'linkedin',
      },
      {
        label: 'GitHub',
        url: 'https://github.com/pratikregmi',
        kind: 'github',
      },
      {
        label: 'GitHub · data science',
        url: 'https://github.com/Pratik-rgp1',
        kind: 'github',
      },
      {
        label: 'YouTube · AIML Explainer',
        url: 'https://www.youtube.com/@AIMLExplainer/videos',
        kind: 'youtube',
      },
      {
        label: 'YouTube · ChaosReel',
        url: 'https://www.youtube.com/@ChaosReel-g4g',
        kind: 'youtube',
      },
      {
        label: 'YouTube · Fun Facts AI',
        url: 'https://www.youtube.com/@funfactsai-f8j/shorts',
        kind: 'youtube',
      },
      {
        label: '+977 986-7306189',
        url: 'tel:+9779867306189',
        kind: 'phone',
      },
      {
        label: 'CV (PDF)',
        url: '/Pratik-Regmi-CV.pdf',
        kind: 'document',
      },
    ],
  },
}

export const contactEndpoint: string = (import.meta.env.VITE_CONTACT_ENDPOINT ?? '').trim()

/** The YouTube channel that shows a project's videos, if there is one. */
export function channelOf(projectId: string) {
  return portfolio.channels.find((c) => c.projectId === projectId)
}

export function projectById(id: string) {
  return portfolio.projects.find((p) => p.id === id)
}

export function zoneById(id: string) {
  return portfolio.skills.find((z) => z.id === id)
}
