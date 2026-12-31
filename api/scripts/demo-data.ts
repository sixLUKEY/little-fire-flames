import type { TermResultEntry } from '../src/routes/learners/dto';

const activities = [
  [
    'Communication',
    'Listening, early sounds and sharing ideas.',
    'Listens closely during story time.',
    'Joins in with familiar songs and stories.',
  ],
  [
    'Movement',
    'Balance, coordination and fine motor skills.',
    'Explores new ways to move with support.',
    'Enjoys reaching, balancing and moving to music.',
  ],
  [
    'Social development',
    'Sharing, trust and playing alongside others.',
    'Is getting comfortable with group activities.',
    'Connects warmly with classmates during play.',
  ],
  [
    'Creative play',
    'Music, colour and sensory exploration.',
    'Explores different sounds and textures.',
    'Tries new materials with enthusiasm.',
  ],
  [
    'Early numeracy',
    'Sorting, matching and recognising patterns.',
    'Is practising matching shapes and colours.',
    'Finds patterns and sorts objects by colour.',
  ],
  [
    'Discovery',
    'Exploring plants, animals and the world around us.',
    'Enjoys exploring the garden with a teacher.',
    'Notices small changes in the garden and asks questions.',
  ],
];

export const subjects = activities.map(([name, description], i) => ({
  subjectId: String(31000001 + i),
  name,
  description,
}));

const groups = [
  ['Tiny Sparks', 'Amina Daniels', 'Sensory play and infant care'],
  ['Little Embers', 'Theo Jacobs', 'Language and movement'],
  ['Bright Flames', 'Zola Ndlovu', 'Creative play and social skills'],
  ['Rising Blazes', 'Leah Adams', 'Early literacy and numeracy'],
];

export const classes = groups.map(([name], i) => ({
  classId: 'LFF-0' + (i + 1),
  name,
  teacherId: String(21000001 + i),
  subjectIds: subjects
    .slice(0, [4, 5, 6, 6][i])
    .map((subject) => subject.subjectId),
}));

export const teachers = groups.map(([, name, description], i) => ({
  name,
  description,
  teacherId: classes[i].teacherId,
  classId: classes[i].classId,
}));

const names = [
  'Ava Williams',
  'Kai Jacobs',
  'Lila Petersen',
  'Eli Adams',
  'Zara Abrahams',
  'Noah Daniels',
  'Mila Hendricks',
  'Leo Smith',
  'Imani Mokoena',
  'Adam Khan',
  'Isla Wilson',
  'Luca Meyer',
  'Maya Naidoo',
  'Owen Johnson',
  'Nala Dube',
  'Liam Ross',
  'Sara Cassim',
  'Asher Davids',
  'Layla George',
  'Ethan Botha',
  'Thandi Nkosi',
  'Ravi Pillay',
  'Aaliyah Thomas',
  'Max Brown',
];

export const learners = names.map((name, i) => {
  const group = classes[Math.floor(i / 6)];
  const report = (
    term: number,
    status: TermResultEntry['status']
  ): TermResultEntry => ({
    term,
    year: 2026,
    status,
    subjects: group.subjectIds.map((_, j) => {
      const result = Math.min(7, 2 + ((i * 3 + j * 2) % 5) + term - 1);
      return {
        name: subjects[j].name,
        result,
        feedback: activities[j][result < 5 ? 2 : 3],
      };
    }),
  });
  const histories = [
    [report(1, 'published'), report(2, 'published'), report(3, 'draft')],
    [report(1, 'draft')],
    [report(1, 'published'), report(2, 'draft')],
    [report(1, 'published')],
    [1, 2, 3, 4].map((term) => report(term, 'published')),
    [],
  ];
  return {
    name,
    studentId: String(11000001 + i),
    classId: group.classId,
    results: [],
    termResults: histories[i % 6],
  };
});
