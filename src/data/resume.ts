// Resume content shown in the Notes window. PLACEHOLDER: replace with the real resume.
// TODO: PDF download is turned off for now; see the TODO in src/components/NotesResume.astro.

export interface ResumeEntry {
  /** e.g. company or school */
  heading: string;
  /** e.g. role, degree, or tech stack */
  sub?: string;
  /** e.g. "June 2023 – Aug 2023" */
  when?: string;
  where?: string;
  bullets?: string[];
}

export interface ResumeSection {
  title: string;
  entries?: ResumeEntry[];
  /** Plain lines, for sections like Skills. */
  lines?: string[];
}

export const resume = {
  name: 'Bryan Han',
  /** Shown in the note's date bar and the sidebar. */
  updated: 'December 2026',
  /** Shown under the name. Keep this to what you're happy to have public. */
  contact: [] as { label: string; href: string }[],
  sections: [
    {
      title: '💼 Experience',
      entries: [
        {
          heading: 'Zagaran Software',
          sub: 'Software Engineer',
          when: 'July 2024 – Present',
          where: 'Boston, MA',
        },
      ],
    },
    {
      title: '🎓 Education',
      entries: [
        {
          heading: 'Harvard College',
          sub: 'Bachelor’s in Computer Science, Secondary in Economics',
          when: 'May 2024',
          where: 'Cambridge, MA',
        },
      ],
    },
    {
      title: '🛠️ Projects',
      entries: [
        {
          heading: 'Personal Website',
          sub: 'Astro, TypeScript, CSS',
          bullets: [
            'A portfolio styled as a macOS desktop, with draggable app windows, a Dock and a resume in Notes, deployed to GitHub Pages.',
          ],
        },
      ],
    },
    {
      title: '⚡ Skills',
      lines: [
        'Languages: Python, C/C++, C#, Java, TypeScript, JavaScript, HTML/CSS',
        'Frameworks & Technologies: Django, Vue, React, Flask, Angular, Astro, .NET, PostgreSQL',
      ],
    },
  ] satisfies ResumeSection[],
};
