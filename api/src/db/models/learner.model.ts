import { DataTypes, Model, Sequelize } from 'sequelize';
import { SubjectResults, TermResultEntry } from '../../routes/learners/dto';

export class Learner extends Model {
  declare name: string;
  declare studentId: string;
  declare classId: string;
  declare results: SubjectResults[];
  declare termResults: TermResultEntry[];
}

export function initLearnerModel(sequelize: Sequelize) {
  Learner.init(
    {
      name: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      studentId: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
      },
      classId: {
        type: DataTypes.STRING,
        allowNull: false,
      },
      results: {
        type: DataTypes.JSONB,
        allowNull: true,
        defaultValue: () => [],
      },
      termResults: {
        type: DataTypes.JSONB,
        allowNull: true,
        defaultValue: () => [],
      },
    },
    { sequelize, tableName: 'learners' }
  );
}
