// Resume content shown in the Notes window. PLACEHOLDER: replace with the real resume.
// To offer a PDF download too, put the file at public/resume.pdf (the button appears automatically).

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
  contact: [{ label: 'GitHub', href: 'https://github.com/bryanhan77' }],
  sections: [
    {
      title: 'Experience',
      entries: [
        {
          heading: 'Company',
          sub: 'Role',
          when: 'Start – End',
          where: 'City, ST',
          bullets: ['What you built or improved, and the result.', 'Another accomplishment.'],
        },
      ],
    },
    {
      title: 'Education',
      entries: [{ heading: 'School', sub: 'Degree', when: 'Year', where: 'City, ST' }],
    },
    {
      title: 'Projects',
      entries: [{ heading: 'Project name', sub: 'Tech stack', bullets: ['What it does.'] }],
    },
    {
      title: 'Skills',
      lines: ['Languages: …', 'Frameworks & tools: …'],
    },
  ] satisfies ResumeSection[],
};
