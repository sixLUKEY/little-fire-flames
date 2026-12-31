// Local-only entry point. Files under scripts/ are excluded from the Lambda build.
import express from 'express';
import cors from 'cors';
import { Sequelize } from 'sequelize';
import { app } from '../src/server';
import { initLearnerModel, Learner } from '../src/db/models/learner.model';
import { initClassModel, Class } from '../src/db/models/class.model';
import { initSubjectModel, Subject } from '../src/db/models/subjects.model';
import { initTeacherModel, Teacher } from '../src/db/models/teachers.model';
import { classes, learners, subjects, teachers } from './demo-data';

const accounts = [
  {
    role: 'principal',
    email: 'principal@lff.test',
    password: 'DemoPrincipal!',
    userId: 'demo-principal',
  },
  {
    role: 'teacher',
    email: 'teacher@lff.test',
    password: 'DemoTeacher!',
    userId: teachers[0].teacherId,
  },
];

async function startDemo() {
  if (process.env.TABLE_NAME) throw new Error("Demo cannot access a configured table");
  if (
    process.env.NODE_ENV === 'production' ||
    process.env.ENV === 'production'
  ) {
    throw new Error('The demo is only available in local development.');
  }
  // Deliberately ignore all application DB configuration and cloud secrets.
  const db = new Sequelize('lff_demo', 'lff_demo', 'demo_local_only', {
    host: '127.0.0.1',
    port: 55432,
    dialect: 'postgres',
    logging: false,
  });
  initLearnerModel(db);
  initClassModel(db);
  initSubjectModel(db);
  initTeacherModel(db);
  await db.sync();
  await db.transaction(async (transaction) => {
    // Only populate a new database. Preserve edits and deletions across restarts.
    for (const model of Object.values(db.models)) {
      if (await model.count({ transaction })) return;
    }
    await Subject.bulkCreate(subjects, { transaction });
    await Teacher.bulkCreate(teachers, { transaction });
    await Class.bulkCreate(classes, { transaction });
    await Learner.bulkCreate(learners, { transaction });
  });

  const demo = express();
  const origins = ['http://localhost:4271', 'http://127.0.0.1:4271'];
  demo.use((req, res, next) => {
    if (req.headers.origin && !origins.includes(req.headers.origin)) {
      res.sendStatus(403);
      return;
    }
    next();
  });
  demo.use(cors({ origin: origins }));
  demo.use(express.json());
  demo.post('/v1/auth/login', (req, res) => {
    const email = String(req.body?.email ?? '')
      .trim()
      .toLowerCase();
    const account = accounts.find(
      (user) => user.email === email && user.password === req.body?.password
    );
    if (!account) {
      res
        .status(401)
        .json({ message: 'Check your local demo email and password.' });
      return;
    }
    const { userId, role } = account;
    res.json({ userId, email, role, token: 'local-demo-' + role });
  });
  demo.use(app);
  demo.listen(3271, '127.0.0.1', () =>
    console.log('Demo API ready on http://127.0.0.1:3271')
  );
}

startDemo().catch((error) => {
  console.error(error);
  process.exit(1);
});
