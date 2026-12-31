import { Sequelize } from 'sequelize';
import {
  SecretsManagerClient,
  GetSecretValueCommand,
} from '@aws-sdk/client-secrets-manager';
import { SequelizeConfig } from './types';

const env = process.env.ENV === 'production' ? 'production' : 'development';

interface DbSecret {
  host: string;
  username: string;
  password: string;
  dbname: string;
  port: string;
}

let _sequelize: Sequelize | null = null;
let _modelsInitialized = false;

async function fetchDbSecret(): Promise<DbSecret> {
  const arn = process.env.DB_SECRET_ARN;
  if (!arn) {
    if (env === 'production') throw new Error('Missing production database secret');
    return {
      host: process.env.DB_HOST || process.env.HOST || 'localhost',
      username: process.env.DB_USER || process.env.POSTGRES_USER || 'myapp_user',
      password: process.env.DB_PASSWORD || process.env.POSTGRES_PASSWORD || 'myapp_password',
      dbname: process.env.DB_NAME || process.env.POSTGRES_DB || 'myapp',
      port: process.env.DB_PORT || process.env.POSTGRES_PORT || '5432',
    };
  }
  const client = new SecretsManagerClient({});
  const resp = await client.send(new GetSecretValueCommand({ SecretId: arn }));
  return JSON.parse(resp.SecretString!) as DbSecret;
}

function buildSequelize(secret: DbSecret): Sequelize {
  const isProd = env === 'production';
  const config: SequelizeConfig = {
    database: secret.dbname,
    host: secret.host,
    env,
    dialect: 'postgres',
    password: secret.password,
    port: parseInt(secret.port),
    username: secret.username,
    logging: isProd ? false : console.log,
  };
  return new Sequelize({
    ...config,
    dialectOptions: isProd
      ? { ssl: { require: true, rejectUnauthorized: true } }
      : undefined,
  });
}

async function registerModels(connection: Sequelize): Promise<void> {
  const { initLearnerModel } = await import('./models/learner.model');
  const { initClassModel } = await import('./models/class.model');
  const { initSubjectModel } = await import('./models/subjects.model');
  const { initTeacherModel } = await import('./models/teachers.model');
  initLearnerModel(connection);
  initClassModel(connection);
  initSubjectModel(connection);
  initTeacherModel(connection);
}

/**
 * Full database setup: fetch credentials, create connection, register models,
 * and authenticate. Call once at app startup.
 */
export async function initializeDb(): Promise<Sequelize> {
  if (_sequelize && _modelsInitialized) return _sequelize;

  if (!_sequelize) {
    const secret = await fetchDbSecret();
    _sequelize = buildSequelize(secret);
  }

  if (!_modelsInitialized) {
    await registerModels(_sequelize);
    _modelsInitialized = true;
  }

  await _sequelize.authenticate();
  // Schema changes are never allowed in the Lambda request path.
  return _sequelize;
}

// Local development uses the configured PostgreSQL connection directly.
export const sequelize = new Sequelize({
  database: process.env.DB_NAME || process.env.POSTGRES_DB || 'myapp',
  host: process.env.DB_HOST || process.env.HOST || 'localhost',
  dialect: 'postgres',
  password: process.env.DB_PASSWORD || process.env.POSTGRES_PASSWORD || 'myapp_password',
  port: parseInt(process.env.DB_PORT || process.env.POSTGRES_PORT || '5432'),
  username: process.env.DB_USER || process.env.POSTGRES_USER || 'myapp_user',
  logging: env === 'development' ? console.log : false,
});

export async function initializeLocalDb(): Promise<Sequelize> {
  if (env === 'production' || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.TABLE_NAME ||
      !['localhost', '127.0.0.1', '::1', 'postgres'].includes(sequelize.config.host ?? '')) {
    throw new Error('Local schema setup requires a development PostgreSQL host');
  }
  await registerModels(sequelize);
  await sequelize.authenticate();
  await sequelize.sync({ alter: true });
  return sequelize;
}
